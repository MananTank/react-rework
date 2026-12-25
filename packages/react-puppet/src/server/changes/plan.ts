import { parse, type SourceFile } from "yuku"
import type {
  ChangeRequest,
  ChangeResult,
  Plan,
  PlanRequest,
} from "../protocol.ts"
import { type Disk, type Edit, openCode, Refusal, spotOf } from "./code.ts"
import { removal, repetition } from "./structure.ts"
import { writeProp } from "./write.ts"

type Kind<K extends ChangeRequest["kind"]> = ChangeRequest & { kind: K }

/** An edit, and the changes it's there for. */
type Step = Edit & {
  by: string[]
  /** The copies that get it. Null for all of them. */
  only: Kind<"prop">["only"]
}

const CONFLICT = "Another change is to the same code. Save again for this one."
const UNSAFE = "Its code can't be changed safely."
const NO_COPY = "Only a copy has this, and that copy isn't in your code."

/** Works out how to write changes into the code, without writing any yet. */
export function planChanges(
  { changes, locked }: PlanRequest,
  disk: Disk
): Plan {
  const problems = new Map<string, Refusal>()
  // One that breaks its file is left out, and the others get another try.
  for (;;) {
    const pending = changes.filter(({ id }) => !problems.has(id))
    const plan = tryPlan(pending, locked, disk, problems)
    if (plan) return plan
  }
}

function tryPlan(
  changes: ChangeRequest[],
  locked: PlanRequest["locked"],
  disk: Disk,
  problems: Map<string, Refusal>
): Plan | null {
  const code = openCode(disk)
  const steps = new Map<SourceFile, Step[]>()
  const shifts = new Map<string, number>()
  const stepsIn = (file: SourceFile) => {
    const own = steps.get(file) ?? []
    steps.set(file, own)
    return own
  }
  const attempt = <T extends ChangeRequest>(
    some: T[],
    work: (change: T) => void
  ) => {
    for (const change of some) {
      try {
        work(change)
      } catch (error) {
        if (!(error instanceof Refusal)) throw error
        problems.set(change.id, error)
      }
    }
  }
  const checkLock = ({ path }: SourceFile) => {
    const reason = locked[path ?? ""]
    if (reason) throw new Refusal(reason)
  }
  const isKind =
    <K extends ChangeRequest["kind"]>(kind: K) =>
    (change: ChangeRequest): change is Kind<K> =>
      change.kind === kind

  attempt(changes.filter(isKind("prop")), (change) => {
    const { id, jsx, path, from, to, only } = change
    const scene = code.sceneOf(jsx)
    const edits = writeProp(scene.element, path, { from, to }, scene, code)
    for (const edit of edits) checkLock(edit.file)
    const known = edits.map((edit) =>
      stepsIn(edit.file).find(
        (step) => meet(step, edit) && !isCopied(step, only)
      )
    )
    const isTaken = known.some((step, i) => step && !isSame(step, edits[i]))
    if (isTaken)
      throw new Refusal(CONFLICT, spotOf(edits[0].file, edits[0].start))
    for (const [i, edit] of edits.entries()) {
      const same = known[i]
      if (same) same.by.push(id)
      else stepsIn(edit.file).push({ ...edit, by: [id], only })
    }
  })

  // Inside out, so a copy has the copies inside of it.
  const byStart = <T extends ChangeRequest>(some: T[]) =>
    some.toSorted((a, b) => b.jsx.start - a.jsx.start)

  attempt(byStart(changes.filter(isKind("instances"))), (change) => {
    const { id, to } = change
    const scene = code.sceneOf(change.jsx)
    const { file, element } = scene
    checkLock(file)
    const { around, after, indents, shift } = repetition(scene, to)
    const own = stepsIn(file)
    const inside = own.filter(
      (step) => step.start >= element.start && step.end <= element.end
    )
    const isIn = ({ only }: Step, copy: number) =>
      only?.repeat === id ? only.copies.includes(copy) : copy === 0 || !only
    const toStep = (span: Omit<Edit, "file">): Step => ({
      ...span,
      file,
      by: [id],
      only: null,
    })
    const inner = indents
      .filter(({ start }) =>
        inside.every((step) => start <= step.start || start >= step.end)
      )
      .map(toStep)
    const copies = Array.from({ length: to - 1 }, (_, i) =>
      apply(
        file.source,
        [...inner, ...inside.filter((step) => isIn(step, i + 1))],
        element
      )
    )
    const kept = own.filter((step) => !inside.includes(step) || isIn(step, 0))
    steps.set(file, [
      ...around.map(toStep),
      ...inner,
      ...kept.map((step) =>
        inside.includes(step) && step.only?.repeat === id
          ? { ...step, only: null }
          : step
      ),
      {
        ...toStep(after(copies)),
        by: [
          id,
          ...inside.filter((step) => !isIn(step, 0)).flatMap(({ by }) => by),
        ],
      },
    ])
    shifts.set(id, shift)
  })

  const orphans = changes.filter(
    (change) =>
      change.kind === "prop" &&
      change.only &&
      !change.only.copies.includes(0) &&
      !shifts.has(change.only.repeat) &&
      !problems.has(change.id)
  )
  for (const { id } of orphans) problems.set(id, new Refusal(NO_COPY))
  if (orphans.length > 0) return null

  attempt(byStart(changes.filter(isKind("removed"))), (change) => {
    const { id } = change
    const scene = code.sceneOf(change.jsx)
    const { file } = scene
    checkLock(file)
    const { span, shift } = removal(scene)
    shifts.set(id, shift)
    const own = stepsIn(file)
    // Several of them can share the one piece of code.
    const same = own.find((step) => isSame(step, { ...span, file }))
    if (same) {
      same.by.push(id)
      return
    }
    // Nothing inside of it is left to change.
    const kept = own.filter(
      (step) => step.start < span.start || step.end > span.end
    )
    steps.set(file, [...kept, { ...span, file, by: [id], only: null }])
  })

  const files: Plan["files"] = {}
  const results: Record<string, ChangeResult> = {}
  for (const change of changes) {
    results[change.id] = { places: [], shift: shifts.get(change.id) ?? 0 }
  }
  for (const [file, own] of steps) {
    const { path, source } = file
    if (!path || own.length === 0) continue
    const sorted = inOrder(own)
    if (breaks(file, apply(source, sorted))) {
      for (const id of new Set(own.flatMap(({ by }) => by))) {
        problems.set(id, new Refusal(UNSAFE))
      }
      return null
    }
    const edits = sorted.map(({ start, end, text }) => ({
      from: start,
      to: end,
      insert: text,
    }))
    files[path] = { version: code.versionOf(path), edits }
    addPlaces(results, file, sorted)
  }
  for (const [id, { message, place }] of problems) {
    results[id] = { problem: message, place }
  }
  return { results, files }
}

/** Whether both are for the same code. Two can add at the same spot. */
const meet = (a: Edit, b: Edit) =>
  a.file === b.file &&
  ((a.start < b.end && b.start < a.end) ||
    (a.start === b.start && a.adds !== undefined && a.adds === b.adds))

const isSame = (a: Edit, b: Edit) =>
  a.file === b.file &&
  a.start === b.start &&
  a.end === b.end &&
  a.text === b.text

/** Two copies can each have their own value for the same prop. */
const isCopied = ({ only: a }: Step, b: Step["only"]) =>
  a !== null &&
  b !== null &&
  a.repeat === b.repeat &&
  !a.copies.some((copy) => b.copies.includes(copy))

/** What goes in front of a character comes before what replaces it. */
const inOrder = <T extends { start: number; end: number }>(edits: T[]) =>
  edits.toSorted((a, b) => a.start - b.start || a.end - b.end)

function apply(
  source: string,
  edits: Omit<Edit, "file">[],
  { start, end } = { start: 0, end: source.length }
) {
  let [text, at] = ["", start]
  for (const edit of inOrder(edits)) {
    text += source.slice(at, edit.start) + edit.text
    at = edit.end
  }
  return text + source.slice(at, end)
}

function breaks(file: SourceFile, text: string) {
  const count = ({ diagnostics }: SourceFile) =>
    diagnostics.filter(({ severity }) => severity === "error").length
  const changed = parse(text, { path: file.path ?? undefined })
  return count(changed) > count(file)
}

/** Where each change ended up, now that the lines have moved. */
function addPlaces(
  results: Record<string, ChangeResult>,
  file: SourceFile,
  steps: Step[]
) {
  const text = apply(file.source, steps)
  let moved = 0
  for (const { start, end, text: added, by } of steps) {
    const at = start + moved + (added.match(/^\s*/)?.[0].length ?? 0)
    moved += added.length - (end - start)
    const lines = text.slice(0, at).split("\n")
    const place = {
      file: file.path ?? "",
      line: lines.length,
      column: (lines.at(-1)?.length ?? 0) + 1,
    }
    for (const id of by) {
      const result = results[id]
      if ("places" in result) result.places.push(place)
    }
  }
}
