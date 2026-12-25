import {
  type Fiber,
  type FiberRoot,
  getDisplayName,
  getFiber,
  getFiberId,
  getReactWorkTagsForFiber,
  isCompositeFiber,
  isHostFiber,
  type ServerComponentInfo,
} from "bippy"
import type { StackFrame } from "bippy/source"
import {
  definitionFrame,
  isAppFrame,
  isUnresolved,
  locationOf,
  resolveFrames,
  type SourceLocation,
  serverDefinitionFrame,
  serverUsageFrame,
  usageFrame,
} from "./sources.ts"

/** The code to change for a node, and the node that code makes. */
export type Jsx = {
  id: string
  usage: StackFrame | null
  /** The name of a plain element. */
  tag: string | null
}

export type TreeNode = {
  id: string
  name: string
  kind: "client" | "server" | "suspense" | "element"
  /** The React key, when the component is one of a list. */
  itemKey: string | null
  /** What an element says, when it holds nothing but text. */
  text?: string
  parent: TreeNode | null
  children: TreeNode[]
  /** One fiber, or every top-level fiber a server component returned. */
  fibers: Fiber[]
  /** The component whose code has the JSX that made it. */
  owner: Fiber | ServerComponentInfo | null
  /** The spot in the bundle with that JSX. */
  usage: StackFrame | null
  /**
   * Where it's used, or where it's defined when a framework renders it.
   * Elements start without one, see `locate`.
   */
  location: SourceLocation | null
}

export type Tree = {
  root: FiberRoot
  nodes: TreeNode[]
  byId: Map<string, TreeNode>
  /** The closest component around each fiber, host elements included. */
  closest: WeakMap<Fiber, TreeNode>
  /** What each piece of JSX made. Stays empty until `traceSources`. */
  bySource: Map<SourceLocation, TreeNode[]>
}

type ServerInfo = ServerComponentInfo & { name: string }

const NEXT_SERVER_INTERNAL =
  /^(?:__next|Next\.|Segment(?:View|Boundary)|(?:Viewport|Metadata)Wrapper$)/

/** Elements that never show up on the page. */
const INVISIBLE = /^(?:head|link|meta|noscript|script|style|template|title)$/

const serverIds = new WeakMap<ServerInfo, string>()
let nextServerId = 0

function serverId(info: ServerInfo) {
  let id = serverIds.get(info)
  if (!id) {
    id = `server-${nextServerId++}`
    serverIds.set(info, id)
  }
  return id
}

/** The server components that rendered this fiber, outermost first. */
function serverInfos(fiber: Fiber): ServerInfo[] {
  const infos = (fiber._debugInfo ?? []) as ServerComponentInfo[]
  return infos.filter(
    (info): info is ServerInfo =>
      typeof info.name === "string" &&
      info.env !== undefined &&
      !NEXT_SERVER_INTERNAL.test(info.name)
  )
}

const isSuspense = (fiber: Fiber) =>
  fiber.tag === getReactWorkTagsForFiber(fiber).SuspenseComponent

/** memo() adds a fiber of its own around the component that does the work. */
const unwrapMemo = (fiber: Fiber) =>
  fiber.tag === getReactWorkTagsForFiber(fiber).MemoComponent && fiber.child
    ? fiber.child
    : fiber

const isCandidate = (fiber: Fiber) =>
  isSuspense(fiber) ||
  (isCompositeFiber(fiber) && getDisplayName(fiber.type) !== null)

/** Library code wrote it, such as the <button> inside a motion.button. */
function isLibraryElement(fiber: Fiber) {
  const owner = fiber._debugOwner
  if (!owner || !("tag" in owner)) return false
  const frame = definitionFrame(owner as Fiber)
  return frame !== null && !isAppFrame(frame)
}

export async function loadTree(root: FiberRoot): Promise<Tree> {
  const unresolved: StackFrame[] = []
  walk(root.current, (fiber) => {
    if (isCandidate(fiber)) {
      unresolved.push(
        ...[usageFrame(fiber), definitionFrame(fiber)].filter(isUnresolved)
      )
    }
    for (const info of serverInfos(fiber)) {
      unresolved.push(
        ...[serverUsageFrame(info), serverDefinitionFrame(info, fiber)].filter(
          isUnresolved
        )
      )
    }
  })
  if (unresolved.length > 0) await resolveFrames(unresolved)
  return buildTree(root)
}

function walk(from: Fiber, visit: (fiber: Fiber) => void) {
  const stack: Fiber[] = [from]
  for (let fiber = stack.pop(); fiber; fiber = stack.pop()) {
    visit(fiber)
    if (fiber.sibling) stack.push(fiber.sibling)
    if (fiber.child) stack.push(fiber.child)
  }
}

function buildTree(root: FiberRoot): Tree {
  const tree: Tree = {
    root,
    nodes: [],
    byId: new Map(),
    closest: new WeakMap(),
    bySource: new Map(),
  }

  const add = (
    parent: TreeNode | null,
    node: Omit<TreeNode, "parent" | "children">
  ) => {
    const added: TreeNode = { ...node, parent, children: [] }
    ;(parent?.children ?? tree.nodes).push(added)
    tree.byId.set(added.id, added)
    return added
  }

  const visit = (first: Fiber | null, parent: TreeNode | null) => {
    for (let fiber = first; fiber; fiber = fiber.sibling) {
      let owner = parent

      for (const info of serverInfos(fiber)) {
        const id = serverId(info)
        const siblings: TreeNode[] = owner?.children ?? tree.nodes
        const last = siblings.at(-1)
        if (last?.id === id) {
          last.fibers.push(fiber)
          owner = last
          continue
        }
        const usage = serverUsageFrame(info)
        const definition = isAppFrame(usage)
          ? null
          : serverDefinitionFrame(info, fiber)
        // Next's own server components resolve to files in node_modules.
        const frame = definition ?? usage
        if (frame && !isAppFrame(frame)) continue
        owner = add(owner, {
          id,
          name: info.name,
          kind: "server",
          itemKey: null,
          fibers: [fiber],
          owner: info.owner ?? null,
          usage,
          location: locationOf(frame),
        })
      }

      const inner = unwrapMemo(fiber)
      const usage = usageFrame(fiber)
      if (isCandidate(fiber)) {
        // A framework renders your pages, so they only show up by definition.
        const definition = isAppFrame(usage) ? null : definitionFrame(inner)
        if (isAppFrame(usage) || isAppFrame(definition)) {
          owner = add(owner, {
            id: `client-${getFiberId(inner)}`,
            name: isSuspense(fiber)
              ? "Suspense"
              : (getDisplayName(fiber.type) ?? "Anonymous"),
            kind: isSuspense(fiber) ? "suspense" : "client",
            itemKey: fiber.key,
            fibers: [inner],
            owner: fiber._debugOwner ?? null,
            usage,
            location: locationOf(definition ?? usage),
          })
        }
      }

      if (isHostFiber(fiber) && typeof fiber.type === "string") {
        if (INVISIBLE.test(fiber.type)) continue
        // The library's component already stands for the element it renders.
        const isRepeat =
          owner?.kind === "client" &&
          isLibraryElement(fiber) &&
          hostNodes(owner).length === 1
        // Nothing of yours is above it, so a framework component wrote it.
        const isFramework = !owner && fiber._debugOwner
        if (!isRepeat && !isFramework) {
          const { children } = fiber.memoizedProps ?? {}
          owner = add(owner, {
            id: `element-${getFiberId(fiber)}`,
            name: fiber.type,
            kind: "element",
            itemKey: fiber.key,
            text: typeof children === "string" ? children : undefined,
            fibers: [fiber],
            owner: fiber._debugOwner ?? null,
            usage,
            location: null,
          })
        }
      }

      if (owner) {
        for (const seen of [fiber, inner]) {
          tree.closest.set(seen, owner)
          if (seen.alternate) tree.closest.set(seen.alternate, owner)
        }
      }
      visit(inner.child, owner)
    }
  }

  visit(root.current.child, null)
  return tree
}

/** A page has thousands of elements, so each is only looked up when needed. */
export async function locate(node: TreeNode) {
  if (node.kind !== "element" || node.location) return
  const { usage } = node
  if (isUnresolved(usage)) await resolveFrames([usage])
  node.location = isAppFrame(usage) ? locationOf(usage) : null
  if (node.location || !node.parent) return
  await locate(node.parent)
  node.location = node.parent.location
}

/** Looks up every node's JSX at once, to get from a file to its nodes. */
export async function traceSources({ byId, bySource }: Tree) {
  if (bySource.size > 0) return
  const nodes = [...byId.values()]
  const unresolved = nodes.map(({ usage }) => usage).filter(isUnresolved)
  if (unresolved.length > 0) await resolveFrames(unresolved)
  for (const node of nodes) {
    const source = locationOf(node.usage)
    if (!source) continue
    const made = bySource.get(source)
    if (made) made.push(node)
    else bySource.set(source, [node])
  }
}

/**
 * What to change for a node in the code. A component that is nothing but this
 * node goes instead of it, since other pages may use that component as well.
 */
export function jsxOf(node: TreeNode): Jsx {
  const owner = pathTo(node).find((at) => at !== node && isOwner(at, node))
  if (owner && isAppFrame(owner.usage) && isSameOnPage(owner, node)) {
    return jsxOf(owner)
  }
  const { id, usage, kind, name } = node
  return { id, usage, tag: kind === "element" ? name : null }
}

function isOwner({ id }: TreeNode, { owner }: TreeNode) {
  if (!owner) return false
  return "tag" in owner
    ? id === `client-${getFiberId(owner as Fiber)}`
    : id === serverIds.get(owner as ServerInfo)
}

function isSameOnPage(a: TreeNode, b: TreeNode) {
  const [hosts, others] = [hostNodes(a), hostNodes(b)]
  return (
    hosts.length > 0 &&
    hosts.length === others.length &&
    hosts.every((host, i) => host === others[i])
  )
}

export function rootOf(element: Element): FiberRoot | null {
  let fiber = getFiber(element)
  while (fiber?.return) fiber = fiber.return
  const root = fiber?.stateNode as FiberRoot | null | undefined
  return root?.current ? root : null
}

export function nodeAt(tree: Tree, element: Element): TreeNode | null {
  for (let el: Element | null = element; el; el = el.parentElement) {
    let fiber = getFiber(el)
    for (; fiber; fiber = fiber.return) {
      const node = tree.closest.get(fiber)
      if (node) return node
    }
  }
  return null
}

/** The outermost DOM nodes a component rendered. */
export function hostNodes(node: TreeNode): (Element | Text)[] {
  const found: (Element | Text)[] = []
  const visit = (fiber: Fiber) => {
    if (isHostFiber(fiber)) {
      // React empties the fibers it unmounts before the tree is read again.
      const host = fiber.stateNode as Element | Text | null
      if (host) found.push(host)
      return
    }
    for (let child = fiber.child; child; child = child.sibling) visit(child)
  }
  node.fibers.forEach(visit)
  return found
}

export function pathTo(node: TreeNode): TreeNode[] {
  const path: TreeNode[] = []
  for (let at: TreeNode | null = node; at; at = at.parent) path.unshift(at)
  return path
}
