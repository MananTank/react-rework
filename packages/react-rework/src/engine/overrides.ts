import {
  type Fiber,
  getDisplayName,
  getFiberById,
  getFiberId,
  getReactWorkTagsForFiber,
  getRenderer,
} from "bippy"
import { cloneElement, isValidElement, type ReactNode } from "react"
import type { Path } from "../server/protocol.ts"
import type { Source } from "./spacing/geometry.ts"
import type { Jsx } from "./tree.ts"

export type { Path }

export type Change = {
  id: string
  /** What changed, e.g. "variant" or "Loading". */
  label: string
  component: string
  undo: () => void
} & (
  | {
      kind: "prop"
      fiberId: number
      path: Path
      from: unknown
      to: unknown
    }
  | { kind: "state"; fiberId: number; from: unknown; to: unknown }
  | { kind: "spacing"; source: Source; from: number; to: number }
  | { kind: "loading"; fiberId: number }
  | { kind: "error"; fiberId: number }
  | { kind: "removed"; jsx: Jsx }
  | {
      kind: "instances"
      jsx: Jsx
      from: 1
      to: number
      fiberId: number
      /** What the copies got from props already changed by hand. */
      shared: Record<string, unknown>
    }
)

export type ChangeOf<Kind extends Change["kind"]> = Change & { kind: Kind }

/** `misses` counts the commits in a row that dropped the value. */
type PropChange = ChangeOf<"prop"> & { misses: number }

const props = new Map<string, PropChange>()
const states = new Map<string, ChangeOf<"state">>()
const suspended = new Map<number, Change>()
const errored = new Map<number, Change>()
/** Boundaries React still has to reset on their next render. */
const recovering = new Set<number>()

const MAX_MISSES = 3

export const getChanges = (): Change[] => [
  ...suspended.values(),
  ...errored.values(),
  ...props.values(),
  ...states.values(),
]

export const readPath = (value: unknown, path: Path): unknown =>
  path.reduce<unknown>(
    (at, key) => (at as Record<string | number, unknown> | undefined)?.[key],
    value
  )

function writePath(target: unknown, path: Path, value: unknown): unknown {
  if (path.length === 0) return value
  const [key, ...rest] = path
  const copy = Array.isArray(target)
    ? [...target]
    : { ...(target as Record<string | number, unknown>) }
  ;(copy as Record<string | number, unknown>)[key] = writePath(
    (copy as Record<string | number, unknown>)[key],
    rest,
    value
  )
  return copy
}

const nameOf = (fiber: Fiber) => getDisplayName(fiber.type) ?? "Suspense"

/* Props */

export function setProp(fiberId: number, path: Path, value: unknown) {
  const fiber = getFiberById(fiberId)
  if (!fiber) return
  const id = `prop-${fiberId}-${path.join(".")}`
  const from = props.has(id)
    ? props.get(id)?.from
    : readPath(fiber.memoizedProps, path)

  if (Object.is(from, value)) {
    props.delete(id)
  } else {
    const change: PropChange = {
      kind: "prop",
      id,
      fiberId,
      path,
      label: path.join("."),
      component: nameOf(fiber),
      from,
      to: value,
      misses: 0,
      undo: () => {
        props.delete(id)
        const latest = getFiberById(fiberId)
        if (latest) writeProp(latest, path, change.from)
      },
    }
    props.set(id, change)
  }
  writeProp(fiber, path, value)
}

export function writeProp(fiber: Fiber, path: Path, value: unknown) {
  const renderer = getRenderer(fiber)
  const boundary = fiber.return
  const { OffscreenComponent } = getReactWorkTagsForFiber(fiber)

  if (boundary?.tag !== OffscreenComponent) {
    // Given a path, React starts over from the props it last rendered, which
    // loses an earlier write from the same tick. So hand it the whole object.
    const next = writePath(fiber.pendingProps, path, value)
    renderer?.overrideProps?.(fiber, [], next)
    return
  }

  // Suspense re-creates its direct children from its own `children` prop on
  // every render, which would drop the override, so change the prop there.
  const [key] = path
  const replace = (child: ReactNode) =>
    isValidElement(child)
      ? cloneElement(child, {
          [key]: readPath(writePath(child.props, path, value), [key]),
        } as object)
      : child
  for (const side of [boundary, boundary.alternate]) {
    if (!side) continue
    const { children } = side.pendingProps as { children: ReactNode }
    side.pendingProps = {
      ...side.pendingProps,
      children: Array.isArray(children)
        ? children.map((child, i) =>
            i === fiber.index ? replace(child) : child
          )
        : replace(children),
    }
  }
  renderer?.scheduleUpdate?.(fiber)
}

/** The page's own code passes the value now, or is about to. */
export const settleProp = ({ id }: ChangeOf<"prop">) => props.delete(id)

/** What a component's props were changed to, by top-level name. */
export function editedProps(fiberId: number) {
  const latest = getFiberById(fiberId)?.memoizedProps ?? {}
  const edited: Record<string, unknown> = {}
  for (const change of props.values()) {
    const [key] = change.path
    if (change.fiberId === fiberId) edited[key] = latest[key]
  }
  return edited
}

/** A component's props without what was changed by hand. */
export function originalProps(fiber: Fiber) {
  const fiberId = getFiberId(fiber)
  let original: unknown = fiber.memoizedProps
  for (const change of props.values()) {
    if (change.fiberId !== fiberId) continue
    original = writePath(original, change.path, change.from)
  }
  return original as Record<string, unknown>
}

/** A parent render passes the original props again, so put the changes back. */
export function reapplyProps() {
  for (const change of props.values()) {
    const fiber = getFiberById(change.fiberId)
    if (!fiber) {
      props.delete(change.id)
      continue
    }
    const current = readPath(fiber.memoizedProps, change.path)
    if (Object.is(current, change.to)) {
      change.misses = 0
    } else if (change.misses++ < MAX_MISSES) {
      change.from = current
      writeProp(fiber, change.path, change.to)
    } else {
      props.delete(change.id)
    }
  }
}

/* State */

/** Mounting again starts a component's state over. */
export function dropStates(fiberId: number) {
  for (const id of states.keys()) {
    if (id.startsWith(`state-${fiberId}-`)) states.delete(id)
  }
}

type Hook = {
  memoizedState: unknown
  queue: { dispatch?: unknown } | null
  next: Hook | null
}

export type StateHook = { index: number; value: unknown }

/** useState and useReducer are the only hooks with a dispatch on their queue. */
export function stateHooks(fiber: Fiber): StateHook[] {
  const { FunctionComponent, ForwardRef, SimpleMemoComponent } =
    getReactWorkTagsForFiber(fiber)
  if (
    fiber.tag !== FunctionComponent &&
    fiber.tag !== ForwardRef &&
    fiber.tag !== SimpleMemoComponent
  ) {
    return []
  }
  const found: StateHook[] = []
  let hook = fiber.memoizedState as unknown as Hook | null
  for (let index = 0; hook; index++, hook = hook.next) {
    if (typeof hook.queue?.dispatch === "function") {
      found.push({ index, value: hook.memoizedState })
    }
  }
  return found
}

export function setHookState(
  fiberId: number,
  index: number,
  path: Path,
  value: unknown,
  label: string
) {
  const fiber = getFiberById(fiberId)
  if (!fiber) return
  const id = `state-${fiberId}-${index}-${path.join(".")}`
  const read = (from: Fiber) =>
    readPath(stateHooks(from).find((hook) => hook.index === index)?.value, path)
  const from = states.has(id) ? states.get(id)?.from : read(fiber)

  if (Object.is(from, value)) {
    states.delete(id)
  } else {
    states.set(id, {
      kind: "state",
      id,
      fiberId,
      label,
      component: nameOf(fiber),
      from,
      to: value,
      undo: () => {
        states.delete(id)
        const latest = getFiberById(fiberId)
        // The component may have moved on by itself since.
        if (latest && Object.is(read(latest), value)) {
          getRenderer(latest)?.overrideHookState?.(
            latest,
            index,
            path as string[],
            from
          )
        }
      },
    })
  }
  getRenderer(fiber)?.overrideHookState?.(fiber, index, path as string[], value)
}

/* Boundaries */

// Next.js uses error boundaries to catch redirects and 404s. They rethrow
// anything else, so they never show an error of their own.
const CONTROL_FLOW = /^(?:Redirect|HTTPAccessFallback)ErrorBoundary$/

export function findSuspense(from: Fiber): Fiber | null {
  const { SuspenseComponent } = getReactWorkTagsForFiber(from)
  for (let fiber: Fiber | null = from; fiber; fiber = fiber.return) {
    if (fiber.tag === SuspenseComponent && fiber.memoizedProps.fallback) {
      return fiber
    }
  }
  return null
}

export function findErrorBoundary(from: Fiber): Fiber | null {
  const { ClassComponent } = getReactWorkTagsForFiber(from)
  for (let fiber: Fiber | null = from; fiber; fiber = fiber.return) {
    // A boundary above <body> would take the whole document down with it.
    if (fiber.type === "body") return null
    if (fiber.tag !== ClassComponent) continue
    const { type } = fiber as unknown as {
      type: { getDerivedStateFromError?: unknown }
    }
    const instance = fiber.stateNode as { componentDidCatch?: unknown } | null
    const catches =
      type.getDerivedStateFromError !== undefined ||
      instance?.componentDidCatch !== undefined
    if (catches && !CONTROL_FLOW.test(getDisplayName(type) ?? "")) {
      return fiber
    }
  }
  return null
}

export const isLoading = (boundary: Fiber) =>
  suspended.has(getFiberId(boundary))
export const isErrored = (boundary: Fiber) => errored.has(getFiberId(boundary))

export function setLoading(boundary: Fiber, isOn: boolean) {
  const id = getFiberId(boundary)
  if (isOn) {
    suspended.set(id, {
      kind: "loading",
      fiberId: id,
      id: `loading-${id}`,
      label: "Loading",
      component: "Suspense",
      undo: () => setLoading(boundary, false),
    })
  } else {
    suspended.delete(id)
  }
  const renderer = getRenderer(boundary)
  renderer?.setSuspenseHandler?.((fiber) => suspended.has(getFiberId(fiber)))
  renderer?.scheduleUpdate?.(getFiberById(id) ?? boundary)
}

export function setErrored(boundary: Fiber, isOn: boolean) {
  const id = getFiberId(boundary)
  if (isOn) {
    errored.set(id, {
      kind: "error",
      fiberId: id,
      id: `error-${id}`,
      label: "Error",
      component: nameOf(boundary),
      undo: () => setErrored(boundary, false),
    })
  } else {
    errored.delete(id)
    recovering.add(id)
  }
  const renderer = getRenderer(boundary)
  // true throws, false resets the boundary, null leaves it alone.
  renderer?.setErrorHandler?.((fiber) => {
    const fiberId = getFiberId(fiber)
    if (errored.has(fiberId)) return true
    return recovering.delete(fiberId) ? false : null
  })
  renderer?.scheduleUpdate?.(getFiberById(id) ?? boundary)
}
