import { ChangeSet, EditorState } from "@codemirror/state"
import { getFiberById } from "bippy"
import type {
  ChangeRequest,
  CodeSpot,
  DiskFile,
  Plan,
  Use,
} from "../server/protocol.ts"
import { DiskError, planOnDisk, readFromDisk, saveToDisk } from "./disk.ts"
import { lockedFiles, messageOf, rewriteFile } from "./file-session.ts"
import { moveTrace, separatorOf, traceText } from "./file-text.ts"
import {
  type Change,
  type ChangeOf,
  originalProps,
  readPath,
  settleProp,
} from "./overrides.ts"
import { locateUsages, siteOf, type Usage, usageOf } from "./sites.ts"
import { locationOf } from "./sources.ts"
import { spacingEdits } from "./spacing/edits.ts"
import { spacingWrites } from "./spacing/save.ts"
import { copyAround, settleStructure } from "./structure.ts"
import { addSources, type Trace } from "./traces.ts"
import { nodeAt, type Tree } from "./tree.ts"

/** `place` is the code that a change went to, or that it couldn't go to. */
export type Outcome =
  | { kind: "saved"; place: CodeSpot | null }
  | { kind: "failed"; problem: string; place: CodeSpot | null }
  /** It waits, since it would change these as well. */
  | { kind: "shared"; uses: Use[] }

type ComponentTask = {
  change: ChangeOf<"prop" | "removed" | "instances">
  usage: Usage
}

type SpacingTask = {
  change: ChangeOf<"spacing">
  usage: Usage
  batch: ChangeOf<"spacing">[]
  request: Omit<Extract<ChangeRequest, { kind: "spacing" }>, "id" | "jsx">
}

type Task = ComponentTask | SpacingTask

/**
 * Writes changes into the code, and tells for each one how that went. Only the
 * confirmed one may change something else as well.
 */
export async function saveChanges(
  changes: Change[],
  tree: Tree,
  confirmed: Change | null
) {
  const outcomes = new Map<Change, Outcome>()
  const fail = (change: Change, problem: string) =>
    outcomes.set(change, { kind: "failed", problem, place: null })

  const tasks: Task[] = []
  const spacing = new Map<HTMLElement, ChangeOf<"spacing">[]>()
  for (const change of changes) {
    if (change.kind === "spacing") {
      const { element } = change.source
      const batch = spacing.get(element) ?? []
      batch.push(change)
      spacing.set(element, batch)
    } else if (change.kind === "state")
      fail(change, "State only lives on the page.")
    else if (change.kind === "loading" || change.kind === "error") {
      fail(change, "This is only forced on the page.")
    } else {
      const usage = usageFor(change)
      if (usage) tasks.push({ change, usage })
      else fail(change, "It isn't on the page anymore.")
    }
  }
  for (const [element, batch] of spacing) {
    const node = nodeAt(tree, element)
    const fiber = node?.fibers.find((fiber) => fiber.stateNode === element)
    if (!fiber || !element.isConnected) {
      for (const change of batch)
        fail(change, "This element has no editable JSX on the page.")
      continue
    }
    if (
      batch.some(
        ({ source }) =>
          element.style.getPropertyPriority(source.property) !== "important"
      )
    ) {
      for (const change of batch)
        fail(change, "The page changed this style. Inspect it again.")
      continue
    }
    const writes = spacingWrites(batch, originalProps(fiber))
    if (typeof writes === "string") {
      for (const change of batch) fail(change, writes)
      continue
    }
    const copy = copyAround(fiber)
    const only = copy ? { repeat: copy.change.id, copies: [copy.index] } : null
    tasks.push({
      change: batch.find((change) => change === confirmed) ?? batch[0],
      usage: usageOf(fiber),
      batch,
      request: { kind: "spacing", writes, only },
    })
  }
  try {
    const traces = await traceFiles(tasks)
    const repeats = changes.filter((change) => change.kind === "instances")
    const requests = tasks.flatMap((task) => {
      const { change, usage } = task
      const problem = problemWith(change, usage, traces, tree)
      const jsx = siteOf(usage, traces)
      if (jsx && !problem)
        return "batch" in task
          ? { ...task.request, id: change.id, jsx }
          : toRequest(task.change, jsx, repeats)
      fail(change, problem ?? "Its code can't be found.")
      return []
    })
    if (requests.length === 0) return outcomes

    const plan = await planOnDisk({
      changes: requests,
      locked: lockedFiles(),
      confirmed: confirmed ? [confirmed.id] : [],
    })
    const failures = await writeFiles(plan)
    for (const { change } of tasks) {
      const result = plan.results[change.id]
      if (!result || outcomes.has(change)) continue
      if ("problem" in result) {
        outcomes.set(change, { kind: "failed", ...result })
        continue
      }
      if ("uses" in result) {
        outcomes.set(change, { kind: "shared", ...result })
        continue
      }
      const { places, shift } = result
      if (change.kind === "spacing" && !places.length) {
        fail(
          change,
          "No matching spacing rule was written. Check the source and try again."
        )
        continue
      }
      const failure = places.map(({ file }) => failures.get(file)).find(Boolean)
      if (failure) {
        fail(change, failure)
        continue
      }
      outcomes.set(change, { kind: "saved", place: places[0] ?? null })
      if (change.kind === "prop") settleProp(change)
      else if (change.kind !== "spacing") settleStructure(change, shift)
    }
  } catch (error) {
    if (!(error instanceof DiskError)) throw error
    for (const { change } of tasks) {
      if (!outcomes.has(change)) fail(change, messageOf(error))
    }
  } finally {
    // A className or a new style object is written once for all its sliders.
    for (const task of tasks) {
      if (!("batch" in task)) continue
      const outcome = outcomes.get(task.change)
      if (!outcome) continue
      for (const change of task.batch) {
        outcomes.set(change, outcome)
        if (outcome.kind === "saved") spacingEdits.settle(change)
      }
    }
  }
  return outcomes
}

function usageFor(change: ComponentTask["change"]): Usage | null {
  if (change.kind !== "prop") {
    const { usage, tag } = change.jsx
    return { frame: usage, tag, around: [], owner: null }
  }
  const fiber = getFiberById(change.fiberId)
  return fiber && usageOf(fiber)
}

/** Reads every file that these are in, and where their JSX is by now. */
async function traceFiles(tasks: Task[]) {
  const sources = await locateUsages(tasks.map(({ usage }) => usage))
  addSources(sources)
  const files = [...new Set(sources.map(({ file }) => file))]
  const traces = new Map<string, Trace>()
  await Promise.all(
    files.map(async (file) => {
      const found = await readFromDisk(file).catch(() => null)
      if (found) traces.set(file, traceText(file, stateOf(found).doc))
    })
  )
  return traces
}

const stateOf = ({ text }: DiskFile) =>
  EditorState.create({ doc: text, extensions: separatorOf(text) })

function problemWith(
  change: Task["change"],
  { frame }: Usage,
  traces: Map<string, Trace>,
  { bySource }: Tree
) {
  const source = locationOf(frame)
  if (source && !source.isApp) return "A library makes this, not your code."
  if (!source || change.kind === "prop" || change.kind === "spacing")
    return null

  // Taking it out of the code takes these away as well.
  const { starts } = traces.get(source.file) ?? { starts: new Map() }
  const others = [...starts]
    .filter(([, start]) => start !== null && start === starts.get(source))
    .flatMap(([same]) => bySource.get(same) ?? [])
    .filter(
      ({ id, fibers: [fiber] }) =>
        id !== change.jsx.id && !copyAround(fiber)?.index
    )
  if (others.length === 0) return null
  const count = others.length === 1 ? "one more" : `${others.length} more`
  return `The same code also makes ${count}.`
}

function toRequest(
  change: ComponentTask["change"],
  jsx: ChangeRequest["jsx"],
  repeats: ChangeOf<"instances">[]
): ChangeRequest {
  const { id, kind } = change
  if (kind === "removed") return { id, jsx, kind }
  if (kind === "instances") return { id, jsx, kind, to: change.to }
  const { path, from, to } = change
  return { id, jsx, kind, path, from, to, only: copiesWith(change, repeats) }
}

/** Which of the copies have a change, when it's inside of something repeated. */
function copiesWith(
  { fiberId, path, to }: ChangeOf<"prop">,
  repeats: ChangeOf<"instances">[]
) {
  const fiber = getFiberById(fiberId)
  const copy = fiber && copyAround(fiber)
  const repeat = repeats.find((change) => change === copy?.change)
  if (!copy || !repeat) return null
  // The copies were made with what was already changed by then.
  const isShared =
    repeat.fiberId === fiberId && Object.is(readPath(repeat.shared, path), to)
  const all = Array.from({ length: repeat.to }, (_, i) => i)
  return { repeat: repeat.id, copies: isShared ? all : [copy.index] }
}

/** Returns why, for each file that couldn't be written. */
async function writeFiles({ files }: Plan) {
  const failures = new Map<string, string>()
  const write = async (file: string) => {
    const { version, edits } = files[file]
    await rewriteFile(file, async (found) => {
      if (found.version !== version) {
        throw new DiskError("This file just changed. Save again.")
      }
      const state = stateOf(found)
      const trace = traceText(file, state.doc)
      const changes = ChangeSet.of(edits, state.doc.length)
      const next = state.update({ changes }).state
      const text = next.sliceDoc()
      const saved = await saveToDisk({ file, text, version })
      moveTrace(trace, changes, next.doc)
      return { text, version: saved.version }
    })
  }
  await Promise.all(
    Object.keys(files).map((file) =>
      write(file).catch((error: unknown) => {
        failures.set(file, messageOf(error))
      })
    )
  )
  return failures
}
