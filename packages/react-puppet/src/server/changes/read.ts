import type { Expression, Node } from "yuku"
import { is, unwrap } from "yuku/utils"
import { OPAQUE_KEY, type Path } from "../protocol.ts"
import type { Code, Scene } from "./code.ts"
import { keyOf, type Origin, originOf } from "./names.ts"

/** Can't be known without running the code. */
export const UNKNOWN = Symbol("unknown")
/** It's there, like a function or an element, and that's all that's known. */
const OPAQUE = Symbol("opaque")

export const isKnown = (value: unknown) => value !== UNKNOWN && value !== OPAQUE

/** Null when it can't be known which way a condition goes. */
export const isTruthy = (value: unknown) =>
  value === UNKNOWN ? null : Boolean(value)

export function readPath(value: unknown, path: Path): unknown {
  let at = value
  for (const key of path) {
    if (!isKnown(at) || at === null || at === undefined) return UNKNOWN
    const inside = Object(at) as Record<string, unknown>
    at = Object.hasOwn(inside, key) ? fromPage(inside[key]) : undefined
  }
  return at
}

const fromPage = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  Object.hasOwn(value, OPAQUE_KEY)
    ? OPAQUE
    : value

/** What an expression, or a part of it, is on the page. */
export function read(
  expression: Node,
  path: Path,
  scene: Scene,
  code: Code
): unknown {
  const node = unwrap(expression) as Node
  const inner = (next: Node, rest: Path = []) => read(next, rest, scene, code)

  switch (node.type) {
    case "Literal":
      return "regex" in node || "bigint" in node
        ? OPAQUE
        : readPath(node.value, path)

    case "TemplateLiteral": {
      const values = node.expressions.map((each) => inner(each))
      return values.every(isKnown)
        ? node.quasis
            .map(({ value }, i) => value.cooked + textOf(values[i]))
            .join("")
        : UNKNOWN
    }

    case "Identifier":
      return readName(node, path, scene, code)

    case "ObjectExpression": {
      const [key, ...rest] = path
      if (key === undefined) return readObject(node, inner)
      for (const property of node.properties.toReversed()) {
        if (is.SpreadElement(property)) {
          const spread = inner(property.argument)
          if (!isKnown(spread)) return UNKNOWN
          const found = spread && readPath(spread, [key])
          if (found !== undefined && spread) return readPath(found, rest)
          continue
        }
        const name = property.computed
          ? inner(property.key)
          : keyOf(property.key)
        if (!isKnown(name)) return UNKNOWN
        if (String(name) === String(key)) return inner(property.value, rest)
      }
      return rest.length > 0 ? UNKNOWN : undefined
    }

    case "ArrayExpression": {
      const items = readItems(node, inner)
      return items ? readPath(items, path) : UNKNOWN
    }

    case "MemberExpression": {
      if (isPropsOfThis(node)) return readProps(scene, path)
      const key = node.computed ? inner(node.property) : keyOf(node.property)
      return isKnown(key)
        ? inner(node.object, [key as string, ...path])
        : UNKNOWN
    }

    case "ChainExpression":
      return inner(node.expression, path)

    case "ConditionalExpression": {
      const isOn = isTruthy(inner(node.test))
      if (isOn === null) return UNKNOWN
      return inner(isOn ? node.consequent : node.alternate, path)
    }

    case "LogicalExpression": {
      const left = inner(node.left)
      if (left === UNKNOWN) return UNKNOWN
      return staysLeft(node.operator, left)
        ? inner(node.left, path)
        : inner(node.right, path)
    }

    case "UnaryExpression": {
      const value = inner(node.argument)
      if (node.operator === "!") {
        const isOn = isTruthy(value)
        return isOn === null ? UNKNOWN : !isOn
      }
      if (node.operator === "-" && typeof value === "number") return -value
      return UNKNOWN
    }

    case "BinaryExpression":
      return readBinary(node.operator, inner(node.left), inner(node.right))

    case "ArrowFunctionExpression":
    case "FunctionExpression":
    case "ClassExpression":
    case "JSXElement":
    case "JSXFragment":
      return OPAQUE

    default:
      return UNKNOWN
  }
}

function readName(node: Node, wanted: Path, scene: Scene, code: Code): unknown {
  if (isUndefined(node, scene)) return wanted.length > 0 ? UNKNOWN : undefined
  const { origin, path } = originOf(node, wanted, scene, code)
  if (origin.kind === "code") return OPAQUE
  if (origin.kind === "index") return origin.index ?? UNKNOWN
  if (origin.kind === "library" || origin.kind === "unknown") return UNKNOWN

  const { taken, fallback } = origin
  if (taken.includes(String(path[0]))) return undefined
  const full = [...origin.path, ...path]
  const at = origin.kind === "prop" ? scene : origin.scene
  if (fallback) {
    const own = readOrigin(origin, origin.path, scene, code)
    if (own === UNKNOWN) return UNKNOWN
    if (own === undefined) return read(fallback, path, at, code)
  }
  const value = readOrigin(origin, full, scene, code)
  if (taken.length === 0 || path.length > 0 || !isObject(value)) return value
  return Object.fromEntries(
    Object.entries(value).filter(([key]) => !taken.includes(key))
  )
}

function readOrigin(
  origin: Extract<Origin, { path: Path }>,
  path: Path,
  scene: Scene,
  code: Code
) {
  if (origin.kind === "prop") return readProps(scene, path)
  if (origin.kind === "value") {
    return read(origin.node, path, origin.scene, code)
  }
  return origin.index === null
    ? UNKNOWN
    : read(origin.list, [origin.index, ...path], origin.scene, code)
}

export const readProps = ({ component }: Scene, path: Path) =>
  component ? readPath(component.props, path) : UNKNOWN

/** `this.props` in a class. */
export const isPropsOfThis = (node: Node) =>
  is.StaticMemberExpression(node) &&
  is.ThisExpression(node.object) &&
  node.property.name === "props"

/** The word `undefined`, which is a name like any other to a parser. */
export const isUndefined = (node: Node, { file }: Scene) =>
  is.Identifier(node) && node.name === "undefined" && !file.bindingOf(node)

/** Whether `left && right`, `||` or `??` is what's on its left. */
export function staysLeft(operator: string, left: unknown) {
  if (operator === "??") return left !== null && left !== undefined
  return operator === "||" ? Boolean(left) : !left
}

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** How a value shows up inside of a longer text. */
export const textOf = (value: unknown) =>
  value === undefined ? "undefined" : String(value)

/** Null when a spread one can't be known. */
function readItems(
  { elements }: Node & { type: "ArrayExpression" },
  inner: (node: Node) => unknown
) {
  const items: unknown[] = []
  for (const element of elements) {
    if (!is.SpreadElement(element)) {
      items.push(element ? inner(element) : undefined)
      continue
    }
    const spread = inner(element.argument)
    if (!Array.isArray(spread)) return null
    items.push(...spread)
  }
  return items
}

function readObject(
  { properties }: Node & { type: "ObjectExpression" },
  inner: (node: Expression) => unknown
) {
  const found: Record<string, unknown> = {}
  for (const property of properties) {
    if (is.SpreadElement(property)) {
      const spread = inner(property.argument)
      if (!isKnown(spread)) return UNKNOWN
      Object.assign(found, spread)
      continue
    }
    const key = property.computed
      ? inner(property.key as Expression)
      : keyOf(property.key)
    if (!isKnown(key)) return UNKNOWN
    found[String(key)] = inner(property.value as Expression)
  }
  return found
}

function readBinary(operator: string, left: unknown, right: unknown) {
  if (!isKnown(left) || !isKnown(right)) return UNKNOWN
  const isText = typeof left === "string" || typeof right === "string"
  const [a, b] = [left as number, right as number]
  switch (operator) {
    case "===":
      return left === right
    case "!==":
      return left !== right
    case "==":
      return left == right
    case "!=":
      return left != right
    case "<":
      return a < b
    case "<=":
      return a <= b
    case ">":
      return a > b
    case ">=":
      return a >= b
    case "+":
      return isText ? textOf(left) + textOf(right) : a + b
    case "-":
      return a - b
    case "*":
      return a * b
    case "/":
      return a / b
    case "%":
      return a % b
    default:
      return UNKNOWN
  }
}
