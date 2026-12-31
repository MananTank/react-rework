import type { Fiber, ServerComponentInfo } from "bippy"
import type { StackFrame } from "bippy/source"
import {
  type ComponentSite,
  type JsxSite,
  OPAQUE_KEY,
} from "../server/protocol.ts"
import { originalProps } from "./overrides.ts"
import {
  isUnresolved,
  locationOf,
  resolveFrames,
  serverUsageFrame,
  type SourceLocation,
  usageFrame,
} from "./sources.ts"
import { outerFiber } from "./structure.ts"
import type { Trace } from "./traces.ts"

/** JSX on the page, with the components it's in from the inside out. */
export type Usage = {
  frame: StackFrame | null
  /** The name of a plain element. */
  tag: string | null
  around: { frame: StackFrame | null; index: number }[]
  owner: { props: Record<string, unknown>; usage: Usage } | null
}

type Owner = Fiber | ServerComponentInfo | null | undefined

export function usageOf(fiber: Fiber): Usage {
  const outer = outerFiber(fiber)
  const owner = outer._debugOwner as Owner
  const around: Usage["around"] = []
  for (let at: Fiber | null = outer; at && at !== owner; at = at.return) {
    if (at._debugOwner === owner) {
      around.push({ frame: usageFrame(at), index: at.index })
    }
  }
  return {
    frame: usageFrame(outer),
    tag: typeof fiber.type === "string" ? fiber.type : null,
    around,
    owner: ownerOf(owner),
  }
}

function ownerOf(owner: Owner): Usage["owner"] {
  if (!owner) return null
  if ("tag" in owner) {
    const fiber = owner as Fiber
    return { props: originalProps(fiber), usage: usageOf(fiber) }
  }
  // React sends these along in development, though their type leaves them out.
  const info = owner as ServerComponentInfo & {
    props?: Record<string, unknown>
  }
  return {
    props: info.props ?? {},
    usage: {
      frame: serverUsageFrame(info),
      tag: null,
      around: [],
      owner: ownerOf(info.owner as Owner),
    },
  }
}

const framesIn = ({ frame, around, owner }: Usage): (StackFrame | null)[] => [
  frame,
  ...around.map(({ frame }) => frame),
  ...(owner ? framesIn(owner.usage) : []),
]

/** Looks up where all of this is, and returns every place in your own code. */
export async function locateUsages(usages: Usage[]) {
  const frames = usages.flatMap(framesIn)
  await resolveFrames(frames.filter(isUnresolved))
  return [...new Set(frames.map(ownLocation))].filter((at) => at !== null)
}

function ownLocation(frame: StackFrame | null): SourceLocation | null {
  const location = locationOf(frame)
  return location?.isApp && /\.[cm]?[jt]sx?$/i.test(location.file)
    ? location
    : null
}

/** Null when it isn't in a file of yours, or not there anymore. */
export function siteOf(
  { frame, tag, around, owner }: Usage,
  traces: Map<string, Trace>
): JsxSite | null {
  const startOf = (frame: StackFrame | null) => {
    const location = ownLocation(frame)
    const trace = location && traces.get(location.file)
    return (location && trace?.starts.get(location)) ?? null
  }
  const location = ownLocation(frame)
  const start = startOf(frame)
  if (!location || start === null) return null
  return {
    file: location.file,
    start,
    tag,
    around: around.flatMap(({ frame, index }) => {
      const at = startOf(frame)
      return at === null ? [] : { start: at, index }
    }),
    owner: owner && componentOf(owner, traces),
  }
}

const componentOf = (
  { props, usage }: NonNullable<Usage["owner"]>,
  traces: Map<string, Trace>
): ComponentSite => ({
  props: toPlain(props) as ComponentSite["props"],
  jsx: siteOf(usage, traces),
})

/** Enough for any props that are written by hand. */
const MAX_VALUES = 2000

const OPAQUE = { [OPAQUE_KEY]: true }

/** What JSON can hold of a value. The rest is only marked as being there. */
function toPlain(value: unknown) {
  let left = MAX_VALUES
  const copy = (value: unknown, isInList: boolean): unknown => {
    if (value === undefined) return isInList ? OPAQUE : undefined
    if (value === null || typeof value === "boolean") return value
    if (typeof value === "string" || Number.isFinite(value)) return value
    if (typeof value !== "object" || left-- <= 0) return OPAQUE
    if (Array.isArray(value)) return value.map((item) => copy(item, true))
    const isPlain = [Object.prototype, null].includes(
      Object.getPrototypeOf(value)
    )
    // An element is a plain object too, but it's code and not data.
    if (!isPlain || "$$typeof" in value) return OPAQUE
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [key, copy(inner, false)])
    )
  }
  return copy(value, false)
}
