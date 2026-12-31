import type {
  CallExpression,
  Expression,
  JSXAttribute,
  JSXElement,
  JSXExpressionContainer,
  JSXText,
  Node,
  TemplateLiteral,
} from "yuku"
import { is, unwrap } from "yuku/utils"
import type { Path } from "../protocol.ts"
import { writeClasses } from "./class-names.ts"
import {
  along,
  ANY,
  type Code,
  type Edit,
  editOf,
  type Goal,
  lineAt,
  Mismatch,
  Refusal,
  refuse,
  refuseComputed,
  refuseOutdated,
  type Scene,
  type Site,
  spotOf,
} from "./code.ts"
import { keyOf, methodOf, type Origin, originOf } from "./names.ts"
import {
  cleanText,
  fitsIn,
  printAttribute,
  printChunk,
  printEntry,
  printText,
  printValue,
  quotesOf,
} from "./print.ts"
import {
  isKnown,
  isPropsOfThis,
  isTruthy,
  isUndefined,
  read,
  readPath,
  readProps,
  staysLeft,
  textOf,
} from "./read.ts"

const isFrom = ({ from }: Goal, value: unknown) =>
  from === ANY || Object.is(from, value)

/** Changes a prop where its value is written, however far away that is. */
export const writeProp = (
  site: Site,
  path: Path,
  goal: Goal,
  code: Code
): Edit[] =>
  along(writeSite(site, path, goal, code), { start: { site, path, goal } })

function writeSite(site: Site, path: Path, goal: Goal, code: Code): Edit[] {
  const { file, element } = site
  const scene: Scene = site
  const { openingElement: open } = element
  const [name, ...rest] = path
  let spread: Node | null = null

  // The last one of two wins.
  for (const attribute of open.attributes.toReversed()) {
    if (is.JSXAttribute(attribute)) {
      if (nameOf(attribute) !== name) continue
      return writeAttribute(attribute, element, rest, goal, scene, code)
    }
    const value = read(attribute.argument, [name], scene, code)
    if (value !== undefined && isKnown(value)) {
      return write(attribute.argument, path, goal, scene, code)
    }
    spread ??= attribute.argument
  }

  if (name === "children" && hasChildren(element)) {
    return writeChildren(element, rest, goal, scene, code)
  }
  if (goal.from !== undefined || rest.length > 0) {
    if (spread) throw refuseComputed(file, spread)
    throw new Mismatch(
      "Your code doesn't set this here.",
      spotOf(file, open.start)
    )
  }
  if (goal.to === undefined) return []
  if (name === "children") return [addText(element, goal.to, scene)]
  // `{...props}` takes it from where the component is used, so that only this
  // one gets it.
  if (spread && passesProps(spread, String(name), scene, code)) {
    return writeOwnProp(path, goal, scene, code)
  }
  return [addAttribute(element, String(name), goal.to, scene)]
}

const nameOf = ({ name }: JSXAttribute) =>
  is.JSXIdentifier(name) ? name.name : null

function passesProps(spread: Node, name: string, scene: Scene, code: Code) {
  const node = unwrap(spread) as Node
  if (isPropsOfThis(node)) return scene.component?.jsx != null
  if (!is.Identifier(node)) return false
  const { origin } = originOf(node, [], scene, code)
  return (
    origin.kind === "prop" &&
    origin.path.length === 0 &&
    !origin.taken.includes(name) &&
    scene.component?.jsx != null
  )
}

/** Changes a prop of the component that this code is in. */
function writeOwnProp(
  path: Path,
  goal: Goal,
  { component }: Scene,
  code: Code
) {
  if (path.length === 0) throw new Refusal("This is every prop at once.")
  if (!component?.jsx) {
    throw new Mismatch("This doesn't come from your code.")
  }
  return writeProp(code.sceneOf(component.jsx), path, goal, code)
}

function addAttribute(
  { openingElement: open }: JSXElement,
  name: string,
  value: unknown,
  { file }: Scene
) {
  if (!/^[\w$-]+$/.test(name)) {
    throw refuse("Its name can't be written as a prop.", file, open)
  }
  const last = open.attributes.at(-1) ?? open.typeArguments ?? open.name
  const { indent, isFirst } = lineAt(file.source, last.start)
  const space = isFirst && last.start > open.start ? `\n${indent}` : " "
  const text = space + printAttribute(name, value)
  const edit = editOf(file, { start: last.end, end: last.end }, text)
  return { ...edit, adds: name }
}

function writeAttribute(
  attribute: JSXAttribute,
  element: JSXElement,
  path: Path,
  goal: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const { file } = scene
  const { value } = attribute
  const expression = is.JSXExpressionContainer(value) ? value.expression : value
  const plain = value === null ? { value: true } : plainValue(expression, scene)

  if (path.length > 0 || !plain) {
    if (!expression || is.JSXEmptyExpression(expression)) {
      throw refuseOutdated(file, attribute)
    }
    const name = nameOf(attribute)
    if (path.length > 0 || !/^class(?:Name)?$/.test(name ?? "")) {
      return write(expression, path, goal, scene, code)
    }
    return either(
      () => write(expression, path, goal, scene, code),
      () => writeClasses(expression, goal, scene, code)
    )
  }

  if (Object.is(plain.value, goal.to)) return []
  if (!isFrom(goal, plain.value)) throw refuseOutdated(file, attribute)
  const { attributes } = element.openingElement
  if (goal.to === undefined && !attributes.some(is.JSXSpreadAttribute)) {
    const before = attributes[attributes.indexOf(attribute) - 1]
    const start = (before ?? element.openingElement.name).end
    return [editOf(file, { start, end: attribute.end }, "")]
  }
  if (is.StringLiteral(value) && typeof goal.to === "string") {
    const span = { start: value.start + 1, end: value.end - 1 }
    const quote = file.source[value.start]
    if (fitsIn(quote, goal.to)) return [editOf(file, span, goal.to)]
  }
  const text = printAttribute(String(nameOf(attribute)), goal.to)
  return [editOf(file, attribute, text)]
}

/** The value of code that is nothing but that value. */
function plainValue(node: Node | null, scene: Scene) {
  if (!node) return null
  if (isUndefined(node, scene)) return { value: undefined }
  if (is.UnaryExpression(node) && node.operator === "-") {
    const { argument } = node
    return is.NumericLiteral(argument) ? { value: -argument.value } : null
  }
  if (is.TemplateLiteral(node) && node.expressions.length === 0) {
    return { value: node.quasis[0].value.cooked }
  }
  return is.StringLiteral(node) ||
    is.NumericLiteral(node) ||
    is.BooleanLiteral(node) ||
    is.NullLiteral(node)
    ? { value: node.value }
    : null
}

/* Children */

function slotsOf({ children }: JSXElement) {
  return children.filter((child) =>
    is.JSXText(child)
      ? cleanText(child.value) !== ""
      : !is.JSXExpressionContainer(child) ||
        !is.JSXEmptyExpression(child.expression)
  )
}

const hasChildren = (element: JSXElement) => slotsOf(element).length > 0

function writeChildren(
  element: JSXElement,
  path: Path,
  goal: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const { file } = scene
  const slots = slotsOf(element)
  const [index, ...inner] = path
  // A single child is `children` itself, and only several make a list.
  const slot = slots.length === 1 ? slots[0] : slots[Number(index)]
  const rest = slots.length === 1 ? path : inner
  if (!slot) throw refuseOutdated(file, element)

  if (is.JSXText(slot) && rest.length === 0)
    return [writeText(slot, goal, scene)]
  if (!is.JSXExpressionContainer(slot)) {
    throw refuse("There's more than text in the code here.", file, slot)
  }
  return write(expressionOf(slot), rest, goal, scene, code)
}

const expressionOf = ({ expression }: JSXExpressionContainer) =>
  expression as Expression

function writeText(text: JSXText, goal: Goal, { file }: Scene): Edit {
  if (!isFrom(goal, cleanText(text.value))) throw refuseOutdated(file, text)
  const raw = file.source.slice(text.start, text.end)
  // Line breaks around the text aren't part of it, so they stay.
  const before = raw.match(/^\s*\n\s*/)?.[0] ?? ""
  const after = raw.match(/\s*\n\s*$/)?.[0] ?? ""
  return editOf(
    file,
    { start: text.start + before.length, end: text.end - after.length },
    printText(String(goal.to ?? ""), before, after)
  )
}

function addText(element: JSXElement, value: unknown, { file }: Scene): Edit {
  const { openingElement: open, closingElement: close } = element
  const text = printText(String(value))
  if (close) {
    return editOf(file, { start: open.end, end: close.start }, text)
  }
  const last = open.attributes.at(-1) ?? open.typeArguments ?? open.name
  const name = file.source.slice(open.name.start, open.name.end)
  const span = { start: last.end, end: element.end }
  return editOf(file, span, `>${text}</${name}>`)
}

/* Values */

/** Tries another way when the first one can't be written. */
function either(first: () => Edit[], second: () => Edit[]) {
  try {
    return first()
  } catch (error) {
    if (error instanceof Refusal) return second()
    throw error
  }
}

function writeIfHere(work: () => Edit[]) {
  try {
    return work()
  } catch (error) {
    if (error instanceof Mismatch) return []
    throw error
  }
}

/** The one of several that the page's value turns out to come from. */
function onlyOne(options: (() => Edit[])[], refusal: Refusal) {
  const found: Edit[][] = []
  for (const option of options) {
    try {
      found.push(option())
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
    }
  }
  if (found.length !== 1) throw refusal
  return found[0]
}

/** Follows an expression to the code that has its value, and changes that. */
function write(
  expression: Node,
  path: Path,
  goal: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const node = unwrap(expression) as Node
  const { file } = scene
  const go = (next: Node, rest: Path = path, wanted = goal) =>
    write(next, rest, wanted, scene, code)
  const value = (of: Node) => read(of, [], scene, code)

  const plain = plainValue(node, scene)
  if (plain) {
    if (path.length > 0 || !isFrom(goal, plain.value)) {
      throw refuseOutdated(file, node)
    }
    if (is.TemplateLiteral(node) && typeof goal.to === "string") {
      return [editChunk(node, 0, goal.to, scene)]
    }
    return [editOf(file, node, printValue(goal.to, quotesOf(file, node)))]
  }

  switch (node.type) {
    case "ObjectExpression":
      return writeEntry(node, path, goal, scene, code)

    case "ArrayExpression": {
      const [key, ...rest] = path
      let left = Number(key)
      for (const item of node.elements) {
        const spread = is.SpreadElement(item) ? value(item.argument) : null
        if (is.SpreadElement(item)) {
          if (!Array.isArray(spread)) break
          if (left < spread.length) return go(item.argument, [left, ...rest])
          left -= spread.length
        } else if (left-- === 0 && item) return go(item, rest)
      }
      throw refuseComputed(file, node)
    }

    case "Identifier":
      return writeName(node, path, goal, scene, code)

    case "MemberExpression": {
      if (isPropsOfThis(node)) return writeOwnProp(path, goal, scene, code)
      const key = node.computed ? value(node.property) : keyOf(node.property)
      if (isKnown(key)) return go(node.object, [key as string, ...path])
      const found = keyWith(value(node.object), path, goal.from)
      if (found === null) throw refuseComputed(file, node)
      return go(node.object, [found, ...path])
    }

    case "ChainExpression":
      return go(node.expression)

    case "ConditionalExpression": {
      const isOn = isTruthy(value(node.test))
      if (isOn !== null) return go(isOn ? node.consequent : node.alternate)
      return onlyOne(
        [() => go(node.consequent), () => go(node.alternate)],
        refuseComputed(file, node)
      )
    }

    case "LogicalExpression": {
      const { left, right, operator } = node
      const known = value(left)
      const isOn = isTruthy(known)
      if (isOn === null) {
        return onlyOne(
          [() => go(left), () => go(right)],
          refuseComputed(file, node)
        )
      }
      if (staysLeft(operator, known)) return go(left)
      // What's on the right is only a default, unless the left one can't be set.
      const canStay = operator !== "&&" && staysLeft(operator, goal.to)
      return canStay && path.length === 0
        ? either(
            () => go(left, path, { from: known, to: goal.to }),
            () => go(right)
          )
        : go(right)
    }

    case "UnaryExpression": {
      const known = value(node.argument)
      const isFlag = known === undefined || typeof known === "boolean"
      if (node.operator !== "!" || !isFlag || typeof goal.to !== "boolean") {
        throw refuseComputed(file, node)
      }
      return go(node.argument, [], { from: known, to: !goal.to })
    }

    case "TemplateLiteral":
      return writeTemplate(node, goal, scene, code)

    case "CallExpression":
      return writeCall(node, path, goal, scene, code)

    default:
      throw refuseComputed(file, node)
  }
}

function writeEntry(
  node: Node & { type: "ObjectExpression" },
  [key, ...rest]: Path,
  goal: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const { file } = scene
  if (key === undefined) throw refuseComputed(file, node)
  for (const property of node.properties.toReversed()) {
    if (is.SpreadElement(property)) {
      const value = read(property.argument, [key], scene, code)
      if (value === undefined) continue
      return write(property.argument, [key, ...rest], goal, scene, code)
    }
    const name = property.computed
      ? read(property.key, [], scene, code)
      : keyOf(property.key)
    if (!isKnown(name)) throw refuseComputed(file, property)
    if (String(name) !== String(key)) continue
    return write(property.value, rest, goal, scene, code)
  }
  if (goal.from !== undefined || rest.length > 0) {
    throw refuseOutdated(file, node)
  }
  const entry = printEntry(String(key), goal.to, quotesOf(file))
  const last = node.properties.at(-1)
  if (!last) {
    // Several controls may add different properties to the same empty style.
    const at = node.end - 1
    return [
      {
        ...editOf(file, { start: at, end: at }, ` ${entry},`),
        adds: String(key),
      },
    ]
  }
  const { indent, isFirst } = lineAt(file.source, last.start)
  const space = isFirst ? `\n${indent}` : " "
  const edit = editOf(
    file,
    { start: last.end, end: last.end },
    `,${space}${entry}`
  )
  return [{ ...edit, adds: String(key) }]
}

function writeName(
  node: Node,
  wanted: Path,
  goal: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const { file } = scene
  const { origin, path, binding } = originOf(node, wanted, scene, code)
  switch (origin.kind) {
    case "library":
      throw refuse(`It comes from ${origin.from}, not your code.`, file, node)
    case "index":
    case "code":
    case "unknown":
      throw refuseComputed(file, node)
  }

  const at = origin.kind === "prop" ? scene : origin.scene
  const follow = (rest: Path, next: Goal) => {
    const full = [...origin.path, ...rest]
    if (origin.kind === "prop") return writeOwnProp(full, next, scene, code)
    return origin.kind === "value"
      ? write(origin.node, full, next, at, code)
      : writeItem(origin, full, next, code)
  }
  const { fallback } = origin
  const isUnset =
    fallback !== null && ownValue(origin, scene, code) === undefined
  const change = () => {
    if (!isUnset) return follow(path, goal)
    const changeDefault = () => write(fallback, path, goal, at, code)
    // The default is for everyone else, so this one gets a value of its own.
    return path.length > 0
      ? changeDefault()
      : either(
          () => follow([], { from: undefined, to: goal.to }),
          changeDefault
        )
  }
  const names = binding ? [{ node, path, binding, scene }] : []
  return along(change(), { names })
}

type Named = Extract<Origin, { path: Path }>

/** What a name gets before its default. */
function ownValue(origin: Named, scene: Scene, code: Code) {
  if (origin.kind === "prop") return readProps(scene, origin.path)
  if (origin.kind === "value") {
    return read(origin.node, origin.path, origin.scene, code)
  }
  const path = [origin.index ?? -1, ...origin.path]
  return read(origin.list, path, origin.scene, code)
}

/** Methods that leave the items as they are, but not where they are. */
const REORDERS =
  /^(?:filter|slice|sort|toSorted|reverse|toReversed|concat|flat)$/

function writeItem(
  { list, index, scene }: Named & { kind: "item" },
  path: Path,
  goal: Goal,
  code: Code
): Edit[] {
  let node = unwrap(list) as Node
  let at = index
  while (is.CallExpression(node) && REORDERS.test(methodOf(node) ?? "")) {
    node = unwrap((node.callee as { object: Expression }).object)
    at = null
  }
  const key = at ?? keyWith(read(node, [], scene, code), path, goal.from)
  if (key === null) throw refuseComputed(scene.file, list)
  const edits = write(node, [key, ...path], goal, scene, code)
  return along(edits, { lists: [list] })
}

/** The only one of several things to have this value, so it has to be it. */
function keyWith(within: unknown, path: Path, value: unknown) {
  if (!isKnown(within) || typeof within !== "object" || !within) return null
  const [key, ...others] = Object.entries(within)
    .filter(([, each]) => Object.is(readPath(each, path), value))
    .map(([key]) => key)
  return key === undefined || others.length > 0 ? null : key
}

function writeCall(
  node: CallExpression,
  path: Path,
  goal: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const { file } = scene
  const callee = unwrap(node.callee) as Node
  const name = is.Identifier(callee)
    ? callee.name
    : is.StaticMemberExpression(callee)
      ? callee.property.name
      : ""
  if (/^use(?:State|Reducer)$/.test(name)) {
    throw refuse("It comes from state, which isn't in your code.", file, node)
  }
  const [first] = node.arguments
  if (name === "useMemo" && is.ArrowFunctionExpression(first)) {
    if (first.expression) return write(first.body, path, goal, scene, code)
  }
  if (/^use[A-Z]/.test(name)) {
    throw refuse(`It comes from ${name}(), as the page runs.`, file, node)
  }
  throw refuseComputed(file, node)
}

/* Text with values in it */

function editChunk(
  { quasis }: TemplateLiteral,
  index: number,
  text: string,
  { file }: Scene
) {
  const { start, value } = quasis[index]
  // One character for the backtick or brace before it.
  const span = { start: start + 1, end: start + 1 + value.raw.length }
  return editOf(file, span, printChunk(text))
}

function writeTemplate(
  node: TemplateLiteral,
  goal: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const { file } = scene
  const { from, to } = goal
  const chunks = node.quasis.map(({ value }) => value.cooked ?? "")
  const refusal = refuseComputed(file, node)
  if (from === ANY) {
    return [
      ...chunks.map((chunk, i) => editChunk(node, i, chunk, scene)),
      ...node.expressions.flatMap((each) =>
        writeIfHere(() => write(each, [], goal, scene, code))
      ),
    ]
  }
  if (typeof from !== "string" || typeof to !== "string") throw refusal

  const known = node.expressions.map((each) => read(each, [], scene, code))
  const shown = known.every(isKnown) ? known.map(textOf) : split(from, chunks)
  if (!shown || join(chunks, shown) !== from) throw refuseOutdated(file, node)

  const next = split(to, chunks)
  if (next) {
    return node.expressions.flatMap((each, i) => {
      if (next[i] === shown[i]) return []
      const isNumber = typeof known[i] === "number"
      if (isNumber && String(Number(next[i])) !== next[i]) throw refusal
      const wanted = isNumber
        ? { from: known[i], to: Number(next[i]) }
        : { from: isKnown(known[i]) ? known[i] : shown[i], to: next[i] }
      return write(each, [], wanted, scene, code)
    })
  }

  // The values are the same, so it's the text around one of them.
  for (const i of chunks.keys()) {
    const before = join(chunks.slice(0, i), shown.slice(0, i))
    const after = join(chunks.slice(i + 1), shown.slice(i + 1), shown[i])
    const isAround =
      to.length >= before.length + after.length &&
      to.startsWith(before) &&
      to.endsWith(after)
    if (isAround) {
      const text = to.slice(before.length, to.length - after.length)
      return [editChunk(node, i, text, scene)]
    }
  }
  throw refusal
}

/** `first` is the value in front, for the part after a chunk. */
const join = (chunks: string[], values: string[], first = "") =>
  first + chunks.map((chunk, i) => chunk + (values[i] ?? "")).join("")

/** What's between the chunks in a text, or null when they aren't all in it. */
function split(text: string, chunks: string[]): string[] | null {
  const [first, ...others] = chunks
  if (!text.startsWith(first)) return null
  const values: string[] = []
  let at = first.length
  for (const [i, chunk] of others.entries()) {
    const isLast = i === others.length - 1
    const next = isLast
      ? text.endsWith(chunk)
        ? text.length - chunk.length
        : -1
      : text.indexOf(chunk, at)
    if (next < at) return null
    values.push(text.slice(at, next))
    at = next + chunk.length
  }
  return at === text.length ? values : null
}
