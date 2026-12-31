import { type Fiber, getDisplayName, type ServerComponentInfo } from "bippy"
import type { StackFrame } from "bippy/source"
import {
  isAppFrame,
  locationOf,
  serverUsageFrame,
  type SourceLocation,
  usageFrame,
} from "./sources.ts"
import { hostNodes, type TreeNode } from "./tree.ts"

/** Enough to find the code, and a deep page would go on for long after. */
const MAX_OWNERS = 5
const MAX_TEXT = 60

/**
 * Names a node for a coding agent, in the format of React Grab. Each `in` is a
 * component of yours, at the line where it has the JSX that led to the node:
 * [<button type="button">Day</button> in Week (at app/week.tsx:12:13)]
 */
export function referenceTo(node: TreeNode) {
  const [host, ...others] = hostNodes(node)
  const html =
    host instanceof Element && others.length === 0 ? openingOf(host) : null
  const isElement = node.kind === "element"
  const parts = [isElement && html ? html : `<${node.name} />`]

  const owners = ownersOf(node)
  if (owners.length > 0) parts.push(...owners)
  else if (node.location) parts.push(at(node.location))
  if (node.itemKey) parts.push(`key: ${JSON.stringify(node.itemKey)}`)
  if (!isElement && html) parts.push(`html: ${html}`)
  return `[${parts.join(" ")}]`
}

const at = ({ file, line, column }: SourceLocation) =>
  `(at ${file}:${line}:${column})`

const isFiber = (owner: Fiber | ServerComponentInfo): owner is Fiber =>
  "tag" in owner

/** The components whose code made it, from the inside out. */
function ownersOf(node: TreeNode) {
  const found: string[] = []
  let usage: StackFrame | null = node.usage
  let owner = node.owner
  while (owner && found.length < MAX_OWNERS) {
    const name = isFiber(owner) ? getDisplayName(owner.type) : owner.name
    // Skips what a library or the framework wrote.
    if (name && isAppFrame(usage)) {
      const location = locationOf(usage)
      found.push(location ? `in ${name} ${at(location)}` : `in ${name}`)
    }
    if (isFiber(owner)) {
      usage = usageFrame(owner)
      owner = owner._debugOwner ?? null
    } else {
      usage = serverUsageFrame(owner)
      owner = owner.owner ?? null
    }
  }
  return found
}

function openingOf(element: Element) {
  const copy = element.cloneNode() as Element
  // Spacing previews live here, and those aren't in the code.
  copy.removeAttribute("style")
  for (const { name, value } of copy.attributes) {
    copy.setAttribute(name, shorten(value))
  }
  if (element.childElementCount === 0) {
    copy.textContent = shorten(element.textContent ?? "")
  }
  return copy.outerHTML
}

function shorten(value: string) {
  const text = value.trim().replace(/\s+/g, " ")
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text
}
