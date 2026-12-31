import {
  type ArrowFunctionExpression,
  type Binding,
  type CallExpression,
  type Expression,
  type Function as FunctionNode,
  type JSXElement,
  type Node,
  type SourceFile,
} from "yuku"
import { is } from "yuku/utils"
import type { Path } from "../protocol.ts"
import type { Code, Scene } from "./code.ts"

type Callable = FunctionNode | ArrowFunctionExpression

/** Which part of a value a name gets, for `{ a: [b = 1], ...rest }`. */
type Pattern = {
  path: Path
  /** For `...rest`: what the names beside it take out. */
  taken: string[]
  /** What it is when there's no value. */
  fallback: Expression | null
}

/** Where a name gets its value. */
export type Origin =
  | (Pattern & { kind: "value"; node: Expression; scene: Scene })
  /** One of the component's props. */
  | (Pattern & { kind: "prop" })
  /** What `.map()` calls a function with. */
  | (Pattern & {
      kind: "item"
      list: Expression
      index: number | null
      scene: Scene
    })
  | { kind: "index"; index: number | null }
  /** A function or a class. */
  | { kind: "code" }
  | { kind: "library"; from: string }
  /** It's assigned as the code runs, or comes in some other way. */
  | { kind: "unknown" }

/** `path` is the part of it that's wanted. */
export function originOf(
  name: Node,
  path: Path,
  scene: Scene,
  code: Code
): { origin: Origin; path: Path; binding: Binding | null } {
  const local = scene.file.bindingOf(name)
  if (!local) return { origin: { kind: "unknown" }, path, binding: null }
  const [member, ...rest] = path
  const found = code.declarationOf(
    local,
    member === undefined ? null : String(member)
  )
  if (!found) {
    const from = local.import?.specifier ?? "a library"
    return { origin: { kind: "library", from }, path, binding: null }
  }
  const { binding, isMember } = found
  const { file } = binding
  const at =
    file === scene.file
      ? scene
      : { file, component: null, element: null, around: [] }
  return {
    origin: originIn(binding, at),
    path: isMember ? rest : path,
    binding,
  }
}

function originIn(binding: Binding, scene: Scene): Origin {
  const { file } = scene
  const pattern: Pattern = { path: [], taken: [], fallback: null }
  let node: Node = binding.declarations[0]
  for (
    let parent = file.parentOf(node);
    parent;
    node = parent, parent = file.parentOf(node)
  ) {
    if (is.Function(parent)) {
      const at = (parent.params as Node[]).indexOf(node)
      return at === -1 ? { kind: "code" } : paramOf(parent, at, pattern, scene)
    }
    switch (parent.type) {
      case "Property": {
        const key = parent.computed ? null : keyOf(parent.key)
        if (key === null) return { kind: "unknown" }
        pattern.path.unshift(key)
        break
      }
      case "AssignmentPattern":
        // Only the name's own one, and not that of a pattern around it.
        if (pattern.path.length === 0) pattern.fallback = parent.right
        break
      case "RestElement": {
        const around = file.parentOf(parent)
        if (!is.ObjectPattern(around)) return { kind: "unknown" }
        pattern.taken = around.properties.flatMap((property) =>
          is.Property(property) ? (keyOf(property.key) ?? []) : []
        )
        break
      }
      case "ObjectPattern":
        break
      case "ArrayPattern":
        pattern.path.unshift((parent.elements as Node[]).indexOf(node))
        break
      case "VariableDeclarator": {
        const isAssigned = binding.references.some(({ isWrite }) => isWrite)
        return parent.init && !isAssigned
          ? { kind: "value", node: parent.init, scene, ...pattern }
          : { kind: "unknown" }
      }
      case "ClassDeclaration":
      case "ClassExpression":
        return { kind: "code" }
      default:
        return { kind: "unknown" }
    }
  }
  return { kind: "unknown" }
}

function paramOf(
  fn: Callable,
  at: number,
  pattern: Pattern,
  scene: Scene
): Origin {
  const { file, element, around, component } = scene
  // Only the functions around the JSX ran to make it.
  if (!element || !isInside(element, fn)) return { kind: "unknown" }
  const list = listOf(fn, file)
  if (list) {
    const made = outermostJsx(element, fn, file)
    const index = around.find(({ start }) => start === made.start)?.index
    if (at === 0) {
      return { kind: "item", list, index: index ?? null, scene, ...pattern }
    }
    return at === 1
      ? { kind: "index", index: index ?? null }
      : { kind: "unknown" }
  }
  return at === 0 && component && fn === componentAround(element, file)
    ? { kind: "prop", ...pattern }
    : { kind: "unknown" }
}

const isInside = (inner: Node, outer: Node) =>
  inner.start >= outer.start && inner.end <= outer.end

/** The list that `.map()` calls a function for each item of. */
function listOf(fn: Callable, file: SourceFile): Expression | null {
  const call = file.parentOf(fn)
  if (!is.CallExpression(call) || (call.arguments[0] as Node) !== fn)
    return null
  return /^(?:map|flatMap)$/.test(methodOf(call) ?? "")
    ? (call.callee as { object: Expression }).object
    : null
}

/** The lists that make JSX once for each of their items, from the inside out. */
export function listsAround(element: JSXElement, file: SourceFile) {
  const component = componentAround(element, file)
  const lists: Expression[] = []
  for (const node of file.ancestors(element)) {
    if (node === component) break
    const list = is.Function(node) && listOf(node, file)
    if (list) lists.push(list)
  }
  return lists
}

/** The name of the method in `object.method()`. */
export const methodOf = ({ callee }: CallExpression) =>
  is.StaticMemberExpression(callee) ? callee.property.name : null

/** What the function returns for an item, which is what the list holds. */
function outermostJsx(element: JSXElement, fn: Callable, file: SourceFile) {
  let outermost: Node = element
  for (const node of file.ancestors(element)) {
    if (node === fn) break
    if (is.JSXElement(node) || is.JSXFragment(node)) outermost = node
  }
  return outermost
}

/** The closest function that React calls, with the props first. */
function componentAround(element: JSXElement, file: SourceFile) {
  for (const node of file.ancestors(element)) {
    if (is.Function(node) && isComponent(node, file)) return node
  }
  return null
}

function isComponent(fn: Callable, file: SourceFile) {
  if (fn.id) return /^[A-Z]/.test(fn.id.name)
  let node: Node | null = file.parentOf(fn)
  // memo() and forwardRef() go around it.
  while (is.CallExpression(node)) node = file.parentOf(node)
  if (is.ExportDefaultDeclaration(node)) return true
  return (
    is.VariableDeclarator(node) &&
    is.Identifier(node.id) &&
    /^[A-Z]/.test(node.id.name)
  )
}

export function keyOf(key: Node): string | null {
  if (is.Identifier(key)) return key.name
  return is.Literal(key) ? String(key.value) : null
}
