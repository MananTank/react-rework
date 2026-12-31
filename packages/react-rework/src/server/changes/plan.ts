import { parse, type SourceFile } from "yuku"
import type {
  ChangeRequest,
  ChangeResult,
  Plan,
  PlanRequest,
  SpacingSite,
  Use,
} from "../protocol.ts"
import {
  type Disk,
  type Code,
  type Edit,
  meet,
  openCode,
  Refusal,
  type Site,
  spotOf,
} from "./code.ts"
import { removal, repetition } from "./structure.ts"
import { usesOf } from "./uses.ts"
import { writeProp } from "./write.ts"

type Kind<K extends ChangeRequest["kind"]> = ChangeRequest & { kind: K }

/** An edit, and the changes it's there for. */
type Step = Omit<Edit, "route"> & {
  by: string[]
  /** The copies that get it. Null for all of them. */
  only: Kind<"prop">["only"]
}

const CONFLICT = "Another change is to the same code. Save again for this one."
const UNSAFE = "Its code can't be changed safely."
const NO_COPY = "Only a copy has this, and that copy isn't in your code."

type LeftOut = {
  problems: Map<string, Refusal>
  /** What each one would change as well. */
  shared: Map<string, Use[]>
}

/** Works out how to write changes into the code, without writing any yet. */
export function planChanges(request: PlanRequest, disk: Disk): Plan {
  if (request.preview) {
    const code = openCode(onceEach(disk))
    const [first, ...rest] = request.preview
    const edits = first && spacingEditsAt(first, code)
    const matches = edits?.length
      ? rest.flatMap((candidate, i) =>
          matchesEdits(candidate, edits, code) ? [i + 1] : []
        )
      : []
    return { results: {}, files: {}, matches }
  }
  const leftOut: LeftOut = { problems: new Map(), shared: new Map() }
  const { problems, shared } = leftOut
  const once = onceEach(disk)
  // Some turn out to break a file or to be shared. The others get another try.
  for (;;) {
    const changes = request.changes.filter(
      ({ id }) => !problems.has(id) && !shared.has(id)
    )
    const plan = tryPlan({ ...request, changes }, once, leftOut)
    if (plan) return plan
  }
}

function tryPlan(
  { changes, locked, confirmed }: PlanRequest,
  disk: Disk,
  { problems, shared }: LeftOut
): Plan | null {
  const code = openCode(disk)
  /** What each change does to the code, and how it got there. */
  const made = new Map<string, Edit[]>()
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

  const props = changes.filter(
    (change) => change.kind === "prop" || change.kind === "spacing"
  )
  attempt(props, (change) => {
    const { id, jsx, only } = change
    const scene = code.sceneOf(jsx)
    // The longhands that freeze an automatic spacer belong together. Resolve
    // all of them before accepting any edit into the plan.
    const writes = change.kind === "spacing" ? change.writes : [change]
    const edits = writes.flatMap(({ path, from, to }) =>
      writeProp(scene, path, { from, to }, code)
    )
    if (
      change.kind === "spacing" &&
      edits.some((edit, i) =>
        edits.slice(0, i).some((other) => meet(other, edit))
      )
    )
      throw new Refusal(CONFLICT, spotOf(scene.file, scene.element.start))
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
    made.set(id, edits)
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
    const toStep = (span: Omit<Edit, "file" | "route">): Step => ({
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
    made.set(id, [wholeOf(scene)])
  })

  const orphans = props.filter(
    (change) =>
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
    made.set(id, [wholeOf(scene)])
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

  const reach = new Map<string, Use[]>()
  for (const change of changes) {
    const { id } = change
    const edits = made.get(id)
    if (!edits || problems.has(id)) continue
    const copied = "only" in change && made.get(change.only?.repeat ?? "")
    // It's in the code of the copies, which are only new.
    if (copied && edits.every((edit) => meet(edit, copied[0]))) continue
    // The same edit can be there for several of them.
    const together = [...made].filter(([, others]) =>
      others.some((other) => edits.some((edit) => isSame(other, edit)))
    )
    if (together.some(([id]) => confirmed.includes(id))) continue
    const all = together.flatMap(([, others]) => others)
    // Recheck the actual writes. A preview is never blanket confirmation
    // for another branch, an unmounted caller or a newly changed file.
    const previewed =
      change.kind === "spacing"
        ? change.previewed?.flatMap(
            (site) => matchesEdits(site, edits, code) ?? []
          )
        : undefined
    const uses = usesOf(edits, all, code, previewed)
    if (uses.length > 0) reach.set(id, uses)
  }
  if (reach.size > 0) {
    for (const [id, uses] of reach) shared.set(id, uses)
    // Nothing is in their way anymore.
    for (const [id, { message }] of problems) {
      if (message === CONFLICT) problems.delete(id)
    }
    return null
  }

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
  for (const [id, uses] of shared) results[id] = { uses }
  return { results, files }
}

/** Reads everything once, however many tries it takes. */
function onceEach({ read, find, list }: Disk): Disk {
  const reads = new Map<string, ReturnType<Disk["read"]>>()
  const finds = new Map<string, string | null>()
  let files: string[] | null = null
  return {
    read(file) {
      const found = reads.get(file) ?? read(file)
      reads.set(file, found)
      return found
    },
    find(importer, specifier) {
      const key = JSON.stringify([importer, specifier])
      const known = finds.get(key)
      if (known !== undefined) return known
      const found = find(importer, specifier)
      finds.set(key, found)
      return found
    },
    list: () => (files ??= list()),
  }
}

/** Stands for JSX as a whole, for what isn't about one of its props. */
const wholeOf = (site: Site): Edit => ({
  file: site.file,
  start: site.element.start,
  end: site.element.end,
  text: "",
  route: { names: [], lists: [], start: { site, path: [], goal: null } },
})

type Span = Omit<Edit, "route">

const isSame = (a: Span, b: Span) =>
  a.file === b.file &&
  a.start === b.start &&
  a.end === b.end &&
  a.text === b.text

function spacingEditsAt({ jsx, writes }: SpacingSite, code: Code) {
  try {
    const site = code.sceneOf(jsx)
    return writes.flatMap(({ path, from, to }) =>
      writeProp(site, path, { from, to }, code)
    )
  } catch (error) {
    if (error instanceof Refusal) return []
    throw error
  }
}

function matchesEdits(candidate: SpacingSite, edits: Edit[], code: Code) {
  const other = spacingEditsAt(candidate, code)
  return other.length === edits.length &&
    other.every((edit) => edits.some((own) => isSame(edit, own)))
    ? other
    : null
}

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
  edits: Omit<Edit, "file" | "route">[],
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
