import type { SpacingSite } from "../../server/protocol.ts"
import { hasDisk, planOnDisk } from "../disk.ts"
import { originalProps, readPath } from "../overrides.ts"
import { siteOf, usageOf } from "../sites.ts"
import { copyAround } from "../structure.ts"
import { nodeAt, type Tree, type TreeNode } from "../tree.ts"
import { spacingEdits } from "./edits.ts"
import type { Source, Space } from "./geometry.ts"
import { createOriginLookup } from "./origin.ts"
import { spacingWrites } from "./save.ts"

type Lookup = ReturnType<typeof createOriginLookup>
type Cache = {
  lookup: Lookup
  matches: WeakMap<HTMLElement, Map<string, Promise<HTMLElement[]>>>
}

// A commit can add rows or switch which prop supplies the value. Cache only
// within one snapshot of the React tree, including in-flight hover requests.
const caches = new WeakMap<Tree, Cache>()

function sameSite(a: TreeNode, b: TreeNode) {
  const frame = a.usage
  return (
    frame?.fileName &&
    frame.fileName === b.usage?.fileName &&
    frame.lineNumber === b.usage.lineNumber &&
    frame.columnNumber === b.usage.columnNumber
  )
}

async function findInstances(tree: Tree, source: Source, lookup: Lookup) {
  const { element, origin } = source
  const node = nodeAt(tree, element)
  if (!node?.usage || node.kind !== "element" || copyAround(node.fibers[0]))
    return []
  // A distinctive value lets us ask which literal would be edited even if
  // two instances currently have different computed sizes. Nothing is saved.
  const probe = [{ source, to: Math.ceil(source.initial) + 0.125 }]
  const writes = spacingWrites(probe, originalProps(node.fibers[0]))
  if (typeof writes === "string" || !writes.length) return []
  const utility = writes.some(({ path }) => path[0] === "className")
  const candidates = [{ element, writes, usage: usageOf(node.fibers[0]) }]
  for (const other of tree.byId.values()) {
    if (other === node || other.kind !== "element" || !other.usage) continue
    const fiber = other.fibers[0]
    const peer = fiber.stateNode
    if (!(peer instanceof HTMLElement) || !peer.isConnected) continue
    // Narrow the search before resolving source maps. A shared utility or
    // style value alone is never proof that the two writes are the same.
    const same = sameSite(node, other)
    if (utility && (!origin || !peer.classList.contains(origin.label))) continue
    if (!same && !utility && !fiber.memoizedProps?.style) continue
    const props = originalProps(fiber)
    if (
      !same &&
      !utility &&
      !writes.some(
        ({ path, from }) =>
          path.length > 1 &&
          from !== undefined &&
          readPath(props, path) === from
      )
    )
      continue
    if (copyAround(fiber)) continue
    const next = spacingWrites(probe, props)
    if (typeof next === "string" || !next.length) continue
    if (!hasDisk && (!same || JSON.stringify(writes) !== JSON.stringify(next)))
      continue
    candidates.push({ element: peer, writes: next, usage: usageOf(fiber) })
  }
  if (candidates.length === 1) return []
  const active = (peer: HTMLElement) =>
    peer === element ||
    !utility ||
    spacingEdits.resolve({ ...source, element: peer }, lookup).origin?.label ===
      origin?.label
  if (!hasDisk) return candidates.map(({ element }) => element).filter(active)

  const { traceUsages } = await import("../save-changes.ts")
  const traces = await traceUsages(candidates.map(({ usage }) => usage))
  const preview: SpacingSite[] = []
  const elements: HTMLElement[] = []
  for (const candidate of candidates) {
    const jsx = siteOf(candidate.usage, traces)
    if (!jsx) {
      if (candidate.element === element) return []
      continue
    }
    preview.push({ jsx, writes: candidate.writes })
    elements.push(candidate.element)
  }
  if (preview.length < 2) return []
  const { matches } = await planOnDisk({
    preview,
    changes: [],
    locked: {},
    confirmed: [],
  })
  return [element, ...(matches ?? []).map((i) => elements[i]).filter(active)]
}

function matchesFor(cache: Cache, element: HTMLElement) {
  let known = cache.matches.get(element)
  if (!known) {
    known = new Map()
    cache.matches.set(element, known)
  }
  return known
}

export async function withInstances(tree: Tree, space: Space): Promise<Space> {
  const cache: Cache = caches.get(tree) ?? {
    lookup: createOriginLookup(),
    matches: new WeakMap(),
  }
  caches.set(tree, cache)
  const sources = await Promise.all(
    space.sources.map(async (candidate) => {
      const source = spacingEdits.has(candidate)
        ? spacingEdits.resolve(candidate, cache.lookup)
        : candidate
      const { element, property, distribution, centeredBy, freezeFlex } = source
      const key = [property, distribution, centeredBy, freezeFlex].join(":")
      const known = matchesFor(cache, element)
      let pending = known.get(key)
      if (!pending) {
        const resolved = spacingEdits.resolve(source, cache.lookup)
        pending = findInstances(tree, resolved, cache.lookup)
          .then((group) => {
            // Keep one stable order whichever instance was picked first.
            group.sort((a, b) =>
              a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
                ? -1
                : 1
            )
            for (const peer of group)
              matchesFor(cache, peer).set(key, Promise.resolve(group))
            return group
          })
          .catch(() => source.instances ?? [])
        known.set(key, pending)
      }
      const instances = await pending
      return {
        ...source,
        instances: instances.length > 1 ? instances : undefined,
      }
    })
  )
  return { ...space, sources }
}
