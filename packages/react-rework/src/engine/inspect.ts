import { type Fiber, getDisplayName, getFiberById, getFiberId } from "bippy"
import {
  getFiberHooks,
  type HooksNode,
  parseHookNames,
  type StackFrame,
} from "bippy/source"
import { isValidElement } from "react"
import {
  findErrorBoundary,
  findSuspense,
  isErrored,
  isLoading,
  type Path,
  setErrored,
  setHookState,
  setLoading,
  setProp,
  stateHooks,
} from "./overrides.ts"
import { loadPropHints, type PropHints } from "./prop-hints.ts"
import {
  isAppFrame,
  isUnresolved,
  locationOf,
  resolveFrames,
  type SourceLocation,
  usageFrame,
} from "./sources.ts"
import { countOf, originalType, RENDER_MARK, setCount } from "./structure.ts"
import type { TreeNode } from "./tree.ts"

export type Field = {
  id: string
  label: string
  value: unknown
  type: "boolean" | "number" | "string" | "readonly"
  options: string[]
  set: (value: unknown) => void
}

export type Force = {
  isOn: boolean
  /** Undefined when there's no boundary to force. */
  set?: (isOn: boolean) => void
  boundary?: string
  location: SourceLocation | null
}

export type Details = {
  /** Null when it can't be repeated. */
  instances: { count: number; set: (count: number) => void } | null
  props: Field[]
  states: Field[]
  loading: Force
  error: Force
}

/** Names from the source: `const [open, setOpen]` is hook 0, "open". */
type HookNames = Map<number, string>

const MAX_DEPTH = 3
const MAX_ITEMS = 8

const hintsByType = new WeakMap<object, PropHints>()
const hookNamesByType = new WeakMap<object, HookNames>()

/** Reads the source once per component, so later reads can stay synchronous. */
export async function prepareDetails(node: TreeNode) {
  const [fiber] = node.fibers
  const type = originalType(fiber.type) as object | null
  if (node.kind !== "client" || !type || hintsByType.has(type)) return
  const [hints, names] = await Promise.all([
    loadPropHints(fiber).catch(() => ({})),
    loadHookNames(fiber).catch(() => new Map()),
  ])
  hintsByType.set(type, hints)
  hookNamesByType.set(type, names)
}

async function loadHookNames(fiber: Fiber): Promise<HookNames> {
  if (stateHooks(fiber).length === 0) return new Map()
  const type = originalType(fiber.type) as Fiber["type"]
  const tree = getFiberHooks({ ...fiber, type })
  const hooks: HooksNode[] = []
  const collect = (nodes: HooksNode[]) => {
    for (const node of nodes) {
      if (node.id !== null && node.isStateEditable) hooks.push(node)
      collect(node.subHooks)
    }
  }
  collect(tree)

  const frameOf = ({ hookSource }: HooksNode): StackFrame => ({
    fileName: hookSource?.fileName ?? undefined,
    lineNumber: hookSource?.lineNumber ?? undefined,
    columnNumber: hookSource?.columnNumber ?? undefined,
  })
  const [parsed] = await Promise.all([
    parseHookNames(tree),
    resolveFrames(hooks.map(frameOf).filter(isUnresolved)),
  ])

  const names: HookNames = new Map()
  for (const hook of hooks) {
    const { fileName, lineNumber, columnNumber } = frameOf(hook)
    const name = parsed.get(`${fileName}:${lineNumber}:${columnNumber}`)
    // State inside a library hook isn't yours to flip.
    if (name && hook.id !== null && isAppFrame(frameOf(hook))) {
      names.set(hook.id, name.replace(/^\[\s*(\w+)[\s\S]*$/, "$1"))
    }
  }
  return names
}

export function readDetails(node: TreeNode): Details {
  const fiber = getFiberById(getFiberId(node.fibers[0])) ?? node.fibers[0]
  const hasFields = node.kind === "client" || node.kind === "element"
  const count = countOf(node)
  return {
    instances: count === null ? null : { count, set: (n) => setCount(node, n) },
    ...(hasFields ? readFields(fiber) : { props: [], states: [] }),
    loading: readForce(findSuspense(fiber), isLoading, setLoading),
    error: readForce(findErrorBoundary(fiber), isErrored, setErrored),
  }
}

function readForce(
  boundary: Fiber | null,
  isOn: (boundary: Fiber) => boolean,
  set: (boundary: Fiber, isOn: boolean) => void
): Force {
  if (!boundary) return { isOn: false, location: null }
  return {
    isOn: isOn(boundary),
    set: (next) => set(boundary, next),
    boundary: getDisplayName(boundary.type) ?? "Suspense",
    location: locationOf(usageFrame(boundary)),
  }
}

function readFields(fiber: Fiber): Pick<Details, "props" | "states"> {
  const type = originalType(fiber.type) as object
  // Every render swaps the current fiber, so writes look it up by id.
  const fiberId = getFiberId(fiber)
  const hints = hintsByType.get(type) ?? {}
  const names = hookNamesByType.get(type)

  const props: Field[] = []
  for (const [key, value] of Object.entries(fiber.memoizedProps ?? {})) {
    if (key === RENDER_MARK || (value === undefined && !hints[key])) continue
    flatten(value, [key], key, props, hints[key], (path, next) =>
      setProp(fiberId, path, next)
    )
  }
  // Props the component accepts but nobody passed here.
  for (const [key, hint] of Object.entries(hints)) {
    if (key in fiber.memoizedProps) continue
    flatten(undefined, [key], key, props, hint, (path, next) =>
      setProp(fiberId, path, next)
    )
  }

  const states: Field[] = []
  for (const { index, value } of stateHooks(fiber)) {
    const label = names?.get(index)
    if (!label) continue
    flatten(value, [], label, states, undefined, (path, next) =>
      setHookState(fiberId, index, path, next, [label, ...path].join("."))
    )
  }

  const isEditable = (field: Field) => field.type !== "readonly"
  return {
    props: [
      ...props.filter(isEditable),
      ...props.filter((field) => !isEditable(field)),
    ],
    states,
  }
}

function flatten(
  value: unknown,
  path: Path,
  label: string,
  fields: Field[],
  hint: PropHints[string] | undefined,
  write: (path: Path, value: unknown) => void,
  depth = 0
) {
  // Lazy children and portals look like plain objects, but their fields belong
  // to React. Only named JSX props (like an icon) get an element preview.
  if (
    isReactObject(value) &&
    (path[0] === "children" || !isValidElement(value))
  ) {
    return
  }
  const children = depth < MAX_DEPTH ? nested(value) : null
  if (children) {
    for (const [key, child] of children) {
      flatten(
        child,
        [...path, key],
        `${label}.${key}`,
        fields,
        undefined,
        write,
        depth + 1
      )
    }
    return
  }
  // A child list too large to expand is already visible in the tree.
  if (path[0] === "children" && Array.isArray(value)) return
  fields.push({
    id: `${label}-${path.join(".")}`,
    label,
    value,
    type: fieldType(value, hint),
    options: hint?.options ?? [],
    set: (next) => write(path, next),
  })
}

function isReactObject(value: unknown) {
  if (typeof value !== "object" || value === null || !("$$typeof" in value)) {
    return false
  }
  const tag = value.$$typeof
  return typeof tag === "symbol" && Symbol.keyFor(tag)?.startsWith("react.")
}

function nested(value: unknown): [string | number, unknown][] | null {
  if (typeof value !== "object" || value === null || isValidElement(value)) {
    return null
  }
  if (Array.isArray(value)) {
    return value.length > 0 && value.length <= MAX_ITEMS
      ? value.map((item, i) => [i, item])
      : null
  }
  const prototype = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) return null
  const all = Object.entries(value)
  return all.length > 0 && all.length <= MAX_ITEMS ? all : null
}

function fieldType(value: unknown, hint: PropHints[string] | undefined) {
  const type = typeof value
  if (type === "boolean" || type === "number" || type === "string") return type
  return value === undefined && hint ? hint.type : "readonly"
}

/** Suspense and fragments are symbols, such as Symbol(react.suspense). */
const elementName = (type: unknown) =>
  typeof type === "symbol"
    ? type.description?.replace("react.", "")
    : (getDisplayName(type) ?? "Anonymous")

export function preview(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value)
  if (typeof value === "function") return `ƒ ${value.name}`.trim()
  if (isValidElement(value)) return `<${elementName(value.type)} />`
  if (Array.isArray(value)) return `[${value.length}]`
  if (typeof value === "object" && value !== null) {
    return value.constructor?.name === "Object"
      ? "{…}"
      : (value.constructor?.name ?? "{…}")
  }
  return String(value)
}
