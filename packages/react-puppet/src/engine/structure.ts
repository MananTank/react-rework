import {
  type Fiber,
  getDisplayName,
  getFiberById,
  getFiberId,
  getReactWorkTagsForFiber,
  getRenderer,
  setFiberId,
} from "bippy"
import { Fragment, isValidElement, type ReactElement } from "react"
import {
  type Change,
  type ChangeOf,
  dropStates,
  editedProps,
  writeProp,
} from "./overrides.ts"
import { isServerFrame, usageFrame } from "./sources.ts"
import { hostNodes, jsxOf, type TreeNode } from "./tree.ts"

/**
 * Removing and repeating components.
 *
 * What a component returns is the only place its children come from, so the
 * closest component above gets a wrapper that edits what it returns. The change
 * then holds for every later render, and React mounts and unmounts for real.
 */

/** A child's position, or Suspense's fallback instead of its children. */
type Step = number | "fallback"

type Edit = {
  path: Step[]
  /** How many to render. None removes it. */
  count: number
  /** The first one keeps this id, though React mounts it again. */
  fiberId: number
  type: unknown
  /** Props already changed by hand, for the copies to share. */
  props: Record<string, unknown>
  change: StructureChange
  /** What it last saw, which only new data from the server replaces. */
  seen: unknown
  isFromServer: boolean
  /**
   * Set once the code makes this edit itself: how many children more that has
   * around it. It holds on until the page runs that code.
   */
  shift: number | null
  /** The props its component had when the server's data had the edit in it. */
  landedWith: WeakSet<object>
}

type StructureChange = ChangeOf<"removed" | "instances">

type Patch = { edits: Edit[]; restore: () => void }

/** By the id of the component whose output they edit. */
const patches = new Map<number, Patch>()
const originals = new WeakMap<object, unknown>()
let relinks: { ownerId: number; edit: Edit; path: Step[] }[] = []

const MAX_COUNT = 100

/** A prop only the wrapper sees. A new value makes React render again. */
export const RENDER_MARK = "data-puppet-render"
let renders = 0

/** A component's own type, when a wrapper stands in for it. */
export const originalType = (type: unknown): unknown =>
  (typeof type === "object" || typeof type === "function") && type !== null
    ? (originals.get(type) ?? type)
    : type

/* Finding a component's place */

type Place = { owner: Fiber; path: Step[] }

/** memo() with a comparator adds a fiber around the one the tree shows. */
export function outerFiber(fiber: Fiber) {
  const { MemoComponent } = getReactWorkTagsForFiber(fiber)
  return fiber.return?.tag === MemoComponent ? fiber.return : fiber
}

const innerFiber = (fiber: Fiber) =>
  fiber.tag === getReactWorkTagsForFiber(fiber).MemoComponent && fiber.child
    ? fiber.child
    : fiber

function placeOf(fiber: Fiber): Place | null {
  const tags = getReactWorkTagsForFiber(fiber)
  const path: Step[] = []
  for (let at = outerFiber(fiber); at.return; at = at.return) {
    const parent: Fiber = at.return
    switch (parent.tag) {
      case tags.FunctionComponent:
      case tags.ForwardRef:
      case tags.SimpleMemoComponent:
      case tags.ClassComponent:
        return { owner: parent, path: [at.index, ...path] }
      // Its children come from a function, which nothing here can follow.
      case tags.ContextConsumer:
      case tags.HostRoot:
        return null
      case tags.SuspenseComponent:
        // The children sit in a fiber of their own, which adds no step.
        if (at.tag !== tags.OffscreenComponent) path.unshift("fallback")
        break
      default:
        if (at.tag !== tags.OffscreenComponent) path.unshift(at.index)
    }
  }
  return null
}

function fiberAt(owner: Fiber, path: Step[]): Fiber | null {
  const { OffscreenComponent } = getReactWorkTagsForFiber(owner)
  let at: Fiber | null = owner
  for (const step of path) {
    let child: Fiber | null = at?.child ?? null
    if (step === "fallback") {
      at = child?.sibling ?? null
      continue
    }
    if (child?.tag === OffscreenComponent) child = child.child
    while (child && child.index !== step) child = child.sibling
    at = child
  }
  return at
}

const isSamePath = (a: Step[], b: Step[]) =>
  a.length === b.length && a.every((step, i) => step === b[i])

/** The edit that repeats this fiber, whichever of the copies it is. */
function repeatOf({ owner, path }: Place) {
  return patches
    .get(getFiberId(owner))
    ?.edits.find(
      (edit) => edit.count > 0 && isSamePath(edit.path, path.slice(0, -1))
    )
}

const COPY = "puppet-copy-"

/** Which of the copies a fiber is in, if any. */
export function copyAround(
  fiber: Fiber
): { change: Change; index: number } | null {
  for (let at: Fiber | null = fiber; at; at = at.return) {
    if (!at.key?.startsWith(COPY)) continue
    const place = placeOf(at)
    const repeat = place && repeatOf(place)
    return repeat
      ? { change: repeat.change, index: Number(at.key.slice(COPY.length)) }
      : null
  }
  return null
}

/** Without these there's no page left to inspect. */
const isDocument = (node: TreeNode) =>
  hostNodes(node).some(({ nodeName }) => /^(?:html|head|body)$/i.test(nodeName))

export const canRemove = (node: TreeNode) =>
  !isDocument(node) && node.fibers.every((fiber) => placeOf(fiber) !== null)

/** How many there are, or null when it can't be repeated. */
export function countOf(node: TreeNode): number | null {
  if (!canRemove(node)) return null
  const places = node.fibers.map(placeOf)
  const repeats = new Set(places.map((place) => place && repeatOf(place)))
  const [repeat] = repeats
  if (repeat && repeats.size === 1) return repeat.count
  return node.fibers.length === 1 ? 1 : null
}

/* Changing it */

export const structureChanges = (): StructureChange[] => [
  ...new Set(
    [...patches.values()].flatMap(({ edits }) =>
      edits.filter(({ shift }) => shift === null).map(({ change }) => change)
    )
  ),
]

export function remove(node: TreeNode) {
  if (!canRemove(node)) return
  const added: [number, Edit][] = []
  const change: StructureChange = {
    kind: "removed",
    id: `remove-${node.id}`,
    jsx: jsxOf(node),
    label: "removed",
    component: node.name,
    undo: () => {
      for (const [ownerId, edit] of added) dropEdit(ownerId, edit)
    },
  }
  // Every place is read first, since each edit moves things around.
  const places = node.fibers.map((fiber) => ({ fiber, place: placeOf(fiber) }))
  for (const { fiber, place } of places) {
    if (!place) continue
    const edit = newEdit(fiber, place.path, 0, change)
    added.push([getFiberId(place.owner), edit])
    addEdit(place.owner, edit)
  }
}

export function setCount(node: TreeNode, wanted: number) {
  const [fiber] = node.fibers
  const place = placeOf(fiber)
  if (!place || countOf(node) === null) return
  const ownerId = getFiberId(place.owner)
  const count = Math.max(1, Math.min(MAX_COUNT, Math.round(wanted)))
  const repeat = repeatOf(place)

  if (repeat) {
    if (count === 1) return dropEdit(ownerId, repeat)
    repeat.count = count
    if (repeat.change.kind === "instances") {
      repeat.change = { ...repeat.change, to: count }
    }
    renderAgain(place.owner)
    return
  }
  if (count === 1) return
  const fiberId = getFiberId(innerFiber(fiber))
  const edit = newEdit(fiber, place.path, count, {
    kind: "instances",
    id: `count-${node.id}`,
    jsx: jsxOf(node),
    fiberId,
    shared: editedProps(fiberId),
    label: "instances",
    component: node.name,
    from: 1,
    to: count,
    undo: () => dropEdit(ownerId, edit),
  })
  addEdit(place.owner, edit)
  relink(ownerId, edit, [...edit.path, 0])
}

function newEdit(
  fiber: Fiber,
  path: Step[],
  count: number,
  change: StructureChange
): Edit {
  const fiberId = getFiberId(innerFiber(fiber))
  const outer = outerFiber(fiber)
  return {
    path,
    count,
    fiberId,
    type: outer.elementType,
    props: editedProps(fiberId),
    change,
    seen: null,
    isFromServer: isServerFrame(usageFrame(outer)),
    shift: null,
    landedWith: new WeakSet(),
  }
}

function addEdit(owner: Fiber, edit: Edit) {
  const ownerId = getFiberId(owner)
  let patch = patches.get(ownerId)
  if (!patch) {
    const edits: Edit[] = []
    patch = { edits, restore: wrapOutput(owner, edits) }
    patches.set(ownerId, patch)
  }
  patch.edits.push(edit)
  renderAgain(owner)
}

function dropEdit(ownerId: number, edit: Edit) {
  const patch = patches.get(ownerId)
  if (!patch?.edits.includes(edit)) return
  const at = patch.edits.indexOf(edit)
  const { path } = edit
  // Anything changed later inside the copies goes with them.
  const kept = patch.edits.filter(
    (other, i) =>
      other !== edit &&
      !(i > at && isSamePath(path, other.path.slice(0, path.length)))
  )
  patch.edits.splice(0, patch.edits.length, ...kept)
  if (kept.length === 0) {
    patch.restore()
    patches.delete(ownerId)
  }
  const owner = getFiberById(ownerId)
  if (!owner) return
  relink(ownerId, edit, path)
  renderAgain(owner)
}

function relink(ownerId: number, edit: Edit, path: Step[]) {
  dropStates(edit.fiberId)
  relinks.push({ ownerId, edit, path })
}

/**
 * Runs right after a commit. A repeated or restored component is a new one to
 * React, so hand it the old id to stay selected and keep its changed props.
 */
export function followStructure() {
  const pending = relinks
  relinks = []
  for (const { ownerId, edit, path } of pending) {
    const owner = getFiberById(ownerId)
    const fiber = owner && fiberAt(owner, path)
    if (fiber && isSameType(fiber.elementType, edit.type)) {
      setFiberId(innerFiber(fiber), edit.fiberId)
    }
  }
  for (const ownerId of patches.keys()) {
    if (!getFiberById(ownerId)) patches.delete(ownerId)
  }
  // React may also render new data without showing it yet.
  landEdits(({ landedWith }, owner) => {
    const props = owner && propsOf(owner)
    return Boolean(props && landedWith.has(props))
  })
}

/* Once the code makes an edit itself */

/** For a page that never says that it runs the new code. */
const LANDING_MS = 10_000

export function settleStructure(change: Change, shift: number) {
  const settled: Edit[] = []
  for (const { edits } of patches.values()) {
    for (const edit of edits) {
      if (edit.change !== change) continue
      edit.shift = shift
      settled.push(edit)
    }
  }
  setTimeout(() => landEdits((edit) => settled.includes(edit)), LANDING_MS)
}

/** Drops edits that would now repeat what the code does. */
function landEdits(isReady: (edit: Edit, owner: Fiber | null) => boolean) {
  for (const [ownerId, { edits }] of patches) {
    const owner = getFiberById(ownerId)
    for (const edit of edits.filter((edit) => isReady(edit, owner))) {
      const { path, shift } = edit
      dropEdit(ownerId, edit)
      // What comes after it among its siblings has moved.
      const at = path.length - 1
      for (const other of edits) {
        const step = other.path[at]
        const isAfter = typeof step === "number" && step > Number(path[at])
        if (isAfter && isSamePath(path.slice(0, at), other.path.slice(0, at))) {
          other.path = other.path.with(at, step + (shift ?? 0))
        }
      }
    }
  }
}

type Family = { current: unknown }
type FindFamily = (type: unknown) => Family | undefined

type Refreshing = {
  scheduleRefresh?: (root: unknown, update: unknown) => void
  setRefreshHandler?: (findFamily: FindFamily) => void
}

const followed = new WeakSet<object>()
/** Tells React which types are versions of the same component. */
let findFamily: FindFamily | null = null
/** One for each component with a wrapper, for when nothing else has it. */
const families = new WeakMap<object, Family>()

/**
 * Fast Refresh finds a component by its own code, and a wrapper isn't that. So
 * the wrappers come off for a moment, and go back around the new code. Has to
 * be there before the first refresh, to know how that finds a component.
 */
export function followRefresh(fiber: Fiber) {
  const renderer = getRenderer(fiber) as Refreshing | null
  if (!renderer?.scheduleRefresh || followed.has(renderer)) return
  followed.add(renderer)
  const { scheduleRefresh, setRefreshHandler } = renderer
  renderer.scheduleRefresh = (root, update) => {
    // This brings new code for the browser. The server sends its own.
    landEdits(({ shift, isFromServer }) => shift !== null && !isFromServer)
    const wrapped = [...patches].filter(([id]) => isInRoot(id, root))
    for (const [, patch] of wrapped) patch.restore()
    scheduleRefresh(root, update)
    for (const [ownerId, patch] of wrapped) {
      const latest = getFiberById(ownerId)
      if (!latest) continue
      patch.restore = wrapOutput(latest, patch.edits)
      renderAgain(latest)
    }
  }
  renderer.setRefreshHandler = (next) => {
    findFamily = next
    setRefreshHandler?.(familyOf)
  }
}

/**
 * New data from the server names a component in a new way each time. React then
 * compares its type, and would start over from one that has a wrapper.
 */
function familyOf(type: unknown): Family | undefined {
  const own = unwrapLazy(type)
  const isWrapped = typeof own === "function" || typeof own === "object"
  const family = isWrapped && own ? families.get(own) : undefined
  return family ? (findFamily?.(own) ?? family) : findFamily?.(type)
}

function keepFamily(owner: Fiber, original: object) {
  families.set(original, { current: original })
  const renderer = getRenderer(owner) as Refreshing | null
  renderer?.setRefreshHandler?.(findFamily ?? (() => undefined))
}

function isInRoot(fiberId: number, root: unknown) {
  let fiber = getFiberById(fiberId)
  while (fiber?.return) fiber = fiber.return
  return fiber?.stateNode === root
}

/* Editing what a component returns */

function renderAgain(owner: Fiber) {
  const { ClassComponent } = getReactWorkTagsForFiber(owner)
  if (owner.tag === ClassComponent) {
    ;(owner.stateNode as { forceUpdate: () => void }).forceUpdate()
  } else {
    // Its own code would pass the mark on, so that gets an empty one.
    const isWrapped = originalType(owner.type) !== owner.type
    writeProp(owner, [RENDER_MARK], isWrapped ? ++renders : undefined)
  }
}

type Render = (...args: unknown[]) => unknown

function propsOf(owner: Fiber): object {
  const { ClassComponent } = getReactWorkTagsForFiber(owner)
  return owner.tag === ClassComponent
    ? (owner.stateNode as unknown as { props: object }).props
    : owner.memoizedProps
}

/** Returns a way to put the component's own code back. */
function wrapOutput(owner: Fiber, edits: Edit[]) {
  const { ClassComponent, ForwardRef } = getReactWorkTagsForFiber(owner)

  if (owner.tag === ClassComponent) {
    const instance = owner.stateNode as unknown as { render: Render }
    const own = Object.getOwnPropertyDescriptor(instance, "render")
    const { render } = instance
    instance.render = () =>
      applyEdits(render.call(instance), edits, propsOf(owner))
    return () => {
      if (own) Object.defineProperty(instance, "render", own)
      else delete (instance as Partial<typeof instance>).render
    }
  }

  const fiber = owner as Fiber & { type: unknown }
  const original = fiber.type
  const wrap =
    (render: Render): Render =>
    (props, ...rest) => {
      const own = { ...(props as Record<string, unknown>) }
      delete own[RENDER_MARK]
      return applyEdits(render(own, ...rest), edits, props as object)
    }
  const wrapper =
    owner.tag === ForwardRef
      ? {
          ...(original as object),
          render: wrap((original as { render: Render }).render),
        }
      : wrap(original as Render)
  Object.defineProperty(wrapper, "displayName", {
    value: getDisplayName(original),
  })
  originals.set(wrapper, original)
  keepFamily(owner, original as object)

  // React copies the type from one side to the other on every render.
  const setType = (type: unknown) => {
    const latest = (getFiberById(getFiberId(owner)) ?? owner) as typeof fiber
    latest.type = type
    if (latest.alternate) (latest.alternate as typeof fiber).type = type
  }
  setType(wrapper)
  return () => setType(original)
}

function applyEdits(output: unknown, edits: Edit[], ownerProps: object) {
  return edits.reduce(
    (value, edit) =>
      editChildren(value, edit.path, (child) =>
        applyEdit(child, edit, ownerProps)
      ),
    output
  )
}

function applyEdit(child: unknown, edit: Edit, ownerProps: object): unknown {
  const { type, count, props } = edit
  if (edit.shift !== null && edit.isFromServer && isElement(child)) {
    // The server sent what the new code makes, which has the edit in it.
    if (child.props !== edit.seen) {
      edit.landedWith.add(ownerProps)
      return child
    }
    edit.landedWith.delete(ownerProps)
  }
  // The component may return something else by now.
  if (!isElement(child) || !isSameType(child.type, type)) return child
  edit.seen = child.props
  if (count === 0) return null
  // It was one child, so React hasn't been told that it needs no key.
  if (child._store) child._store.validated = 1
  // The page's own ref keeps pointing at the first one.
  const shared: Record<string, unknown> = { ...child.props }
  delete shared.ref
  return Array.from({ length: count }, (_, i) =>
    i === 0 ? child : cloneWith(child, { ...shared, ...props }, `${COPY}${i}`)
  )
}

/** Fast Refresh swaps a component's type but keeps its name. */
const isSameType = (a: unknown, b: unknown) =>
  a === b ||
  (typeof a !== "string" &&
    typeof b !== "string" &&
    getDisplayName(a) !== null &&
    getDisplayName(a) === getDisplayName(b))

type AnyElement = ReactElement<Record<string, unknown>> & {
  _store?: { validated: number }
  _debugInfo?: unknown[] | null
}

const isElement = (value: unknown): value is AnyElement => isValidElement(value)

type EditChild = (child: unknown) => unknown

/** Walks to a child the way React numbers them, copying only what's on the way. */
function editChildren(value: unknown, path: Step[], edit: EditChild): unknown {
  const children = unwrap(value)
  const [step, ...rest] = path
  if (typeof step !== "number") return value

  // React skips a fragment that is the only child and has no key.
  if (
    isElement(children) &&
    children.type === Fragment &&
    children.key === null
  ) {
    return editProp(children, "children", path, edit)
  }
  if (Array.isArray(children)) {
    if (step >= children.length) return value
    const copy = [...children]
    copy[step] = editNode(copy[step], rest, edit)
    return withDebugInfo(copy, children)
  }
  if (step !== 0) return value
  const next = editNode(children, rest, edit)
  // Copies get a list of their own, the same as they would among siblings.
  return rest.length === 0 && Array.isArray(next) ? [next] : next
}

function editNode(value: unknown, path: Step[], edit: EditChild): unknown {
  const node = unwrap(value)
  if (path.length === 0) return edit(node)
  if (Array.isArray(node)) return editChildren(node, path, edit)
  if (isElement(node)) {
    return path[0] === "fallback"
      ? editProp(node, "fallback", path.slice(1), edit)
      : editProp(node, "children", path, edit)
  }
  if (isPortal(node)) {
    return { ...node, children: editChildren(node.children, path, edit) }
  }
  return value
}

const editProp = (
  element: AnyElement,
  prop: "children" | "fallback",
  path: Step[],
  edit: EditChild
) =>
  cloneWith(element, {
    ...element.props,
    [prop]: editChildren(element.props[prop], path, edit),
  })

const isPortal = (value: unknown): value is { children: unknown } =>
  (value as { $$typeof?: symbol } | null)?.$$typeof ===
  Symbol.for("react.portal")

type Lazy = {
  $$typeof?: symbol
  _init?: (payload: unknown) => unknown
  _payload?: unknown
  then?: unknown
  status?: string
  value?: unknown
}

/** What's inside of a lazy wrapper, or the wrapper while that's on its way. */
function unwrapLazy(value: unknown): unknown {
  const lazy = value as Lazy | null | undefined
  if (lazy?.$$typeof !== Symbol.for("react.lazy")) return value
  try {
    return lazy._init?.(lazy._payload) ?? value
  } catch {
    return value
  }
}

/** What the server sends arrives in wrappers. Rendered ones are ready to read. */
function unwrap(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value
  const node = value as Lazy
  let inner = unwrapLazy(value)
  if (inner !== value) {
    // It was lazy, and now it's here.
  } else if (typeof node.then === "function" && node.status === "fulfilled") {
    inner = node.value
  } else {
    return value
  }
  const next = unwrap(inner)
  if (isElement(next)) return withDebugInfo(cloneWith(next, next.props), value)
  return Array.isArray(next) ? withDebugInfo([...next], value) : next
}

/** Names the server components around it, which the tree is built from. */
function withDebugInfo<T extends object>(target: T, source: object): T {
  const read = (from: object) =>
    (from as { _debugInfo?: unknown[] | null })._debugInfo ?? []
  const all = [...new Set([...read(source), ...read(target)])]
  if (all.length > 0) {
    Object.defineProperty(target, "_debugInfo", {
      configurable: true,
      value: all,
      writable: true,
    })
  }
  return target
}

/** cloneElement() drops what React and the tree know about the original. */
function cloneWith(
  element: AnyElement,
  props: Record<string, unknown>,
  key: string | null = element.key
): AnyElement {
  const fields = Object.getOwnPropertyDescriptors(element)
  const set = (name: string, value: unknown) => {
    ;(fields as Record<string, PropertyDescriptor>)[name] = {
      ...(fields as Record<string, PropertyDescriptor>)[name],
      configurable: true,
      value,
    }
  }
  set("props", props)
  set("key", key)
  if (element._store) set("_store", { ...element._store, validated: 1 })
  if ("_debugInfo" in element) set("_debugInfo", element._debugInfo)
  return Object.create(Object.getPrototypeOf(element), fields)
}
