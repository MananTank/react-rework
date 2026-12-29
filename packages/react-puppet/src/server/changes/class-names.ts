import type { CallExpression, Node } from "yuku"
import { is, unwrap } from "yuku/utils"
import type { Path } from "../protocol.ts"
import {
  along,
  ANY,
  type Code,
  type Edit,
  editOf,
  type Goal,
  refuse,
  refuseComputed,
  refuseOutdated,
  type Route,
  type Scene,
} from "./code.ts"
import { keyOf, methodOf, originOf } from "./names.ts"
import { fitsIn, printChunk, printValue, quotesOf } from "./print.ts"
import { isKnown, isTruthy, read, staysLeft } from "./read.ts"
import { writeProp } from "./write.ts"

/** A piece of code with class names in it. */
type Piece = { node: Node; text: string; write: (text: string) => Edit }

/** Where the component takes class names, though it wasn't given any. */
type Opening = { add: (classes: string) => Edit[] }

type Found = Piece | Opening

const isPiece = (found: Found): found is Piece => "text" in found

const foundAlong = (found: Found[], route: Partial<Route>): Found[] =>
  found.map((each) =>
    isPiece(each)
      ? { ...each, write: (text) => along([each.write(text)], route)[0] }
      : { add: (classes) => along(each.add(classes), route) }
  )

/** These put all the class names they're given into one string. */
const JOINERS = /^(?:cn|cx|clsx|classnames|classNames|twMerge|twJoin)$/

const wordsIn = (text: string) => text.split(/\s+/).filter(Boolean)

/**
 * A class name can come from any of the pieces that `cn(…)` and the like put
 * together, so each changed one is looked up on its own.
 */
export function writeClasses(
  expression: Node,
  { from, to }: Goal,
  scene: Scene,
  code: Code
): Edit[] {
  const { file } = scene
  const found = collect(expression, [], scene, code)
  const pieces = found.filter(isPiece)
  if (from === ANY) {
    if (pieces.length === 0) throw refuseOutdated(file, expression)
    return pieces.map(({ text, write }) => write(text))
  }
  if (!isText(from) || !isText(to)) throw refuseComputed(file, expression)
  const opening = found.find((each): each is Opening => !isPiece(each))

  const before = wordsIn(from ?? "")
  const after = wordsIn(to ?? "")
  const pieceOf = (word: string | undefined) => {
    const having = pieces.filter(({ text }) =>
      wordsIn(text).includes(word ?? "")
    )
    return having.length === 1 ? having[0] : null
  }

  const words = new Map(pieces.map((piece) => [piece, wordsIn(piece.text)]))
  const edits: Edit[] = []
  for (const { removed, added, at } of difference(before, after)) {
    for (const [i, word] of removed.entries()) {
      const piece = pieceOf(word)
      if (!piece) {
        throw refuse(
          `No single place in your code sets ${word}.`,
          file,
          expression
        )
      }
      const own = words.get(piece) ?? []
      own.splice(own.indexOf(word), 1, ...(i === 0 ? added : []))
    }
    if (removed.length > 0) continue

    const isLast = at === before.length
    const [previous, next] = [pieceOf(before[at - 1]), pieceOf(before[at])]
    if (isLast && opening) edits.push(...opening.add(added.join(" ")))
    else if (previous) {
      const own = words.get(previous) ?? []
      own.splice(own.indexOf(before[at - 1]) + 1, 0, ...added)
    } else if (next) {
      const own = words.get(next) ?? []
      own.splice(own.indexOf(before[at]), 0, ...added)
    } else throw refuseComputed(file, expression)
  }

  for (const [piece, own] of words) {
    const text = own.join(" ")
    if (text === wordsIn(piece.text).join(" ")) continue
    // The space around it keeps it apart from what comes before and after.
    const [start] = piece.text.match(/^\s*/) ?? [""]
    const [end] = piece.text.match(/\s*$/) ?? [""]
    edits.push(piece.write(start + text + end))
  }
  return edits
}

const isText = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === "string"

type Difference = { removed: string[]; added: string[]; at: number }

/** The runs of words that differ. `at` is where each one starts in `before`. */
function difference(before: string[], after: string[]): Difference[] {
  // How many words the rests of both still have in common.
  const common = Array.from({ length: before.length + 1 }, () =>
    Array.from({ length: after.length + 1 }, () => 0)
  )
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      common[i][j] =
        before[i] === after[j]
          ? common[i + 1][j + 1] + 1
          : Math.max(common[i + 1][j], common[i][j + 1])
    }
  }
  const found: Difference[] = []
  let [i, j] = [0, 0]
  let run: Difference | null = null
  while (i < before.length || j < after.length) {
    if (i < before.length && before[i] === after[j]) {
      run = null
      i++
      j++
      continue
    }
    if (!run) found.push((run = { removed: [], added: [], at: i }))
    const isRemoved =
      j >= after.length ||
      (i < before.length && common[i + 1][j] >= common[i][j + 1])
    if (isRemoved) run.removed.push(before[i++])
    else run.added.push(after[j++])
  }
  return found
}

/** Every piece of code that gives this expression some of its class names. */
function collect(
  expression: Node,
  path: Path,
  scene: Scene,
  code: Code
): Found[] {
  const node = unwrap(expression) as Node
  const { file } = scene
  const go = (next: Node, rest: Path = path) => collect(next, rest, scene, code)
  const value = (of: Node) => read(of, [], scene, code)

  if (is.StringLiteral(node)) {
    const write = (text: string) => {
      const isAttribute = is.JSXAttribute(file.parentOf(node))
      const span = { start: node.start + 1, end: node.end - 1 }
      return isAttribute && fitsIn(file.source[node.start], text)
        ? editOf(file, span, text)
        : editOf(file, node, printLiteral(text))
    }
    const printLiteral = (text: string) => {
      const literal = printValue(text, quotesOf(file, node))
      return is.JSXAttribute(file.parentOf(node)) ? `{${literal}}` : literal
    }
    return path.length === 0 ? [{ node, text: node.value, write }] : []
  }

  switch (node.type) {
    case "TemplateLiteral":
      return node.quasis.flatMap((quasi, i) => {
        const { start, value: chunk } = quasi
        const span = { start: start + 1, end: start + 1 + chunk.raw.length }
        const text = chunk.cooked ?? ""
        const write = (next: string) => editOf(file, span, printChunk(next))
        const inside = node.expressions[i]
        return [{ node: quasi, text, write }, ...(inside ? go(inside) : [])]
      })

    case "ArrayExpression":
      return path.length === 0
        ? node.elements.flatMap((item) => (item ? go(item) : []))
        : []

    case "ObjectExpression": {
      const [key, ...rest] = path
      return node.properties.flatMap((property) => {
        if (is.SpreadElement(property)) return []
        const name = property.computed ? null : keyOf(property.key)
        if (key !== undefined) {
          return name === String(key) ? go(property.value, rest) : []
        }
        // `{ "is-open": isOpen }` has the class name as its key.
        if (name === null || isTruthy(value(property.value)) === false)
          return []
        const write = (text: string) =>
          editOf(
            file,
            property.key,
            printValue(text, quotesOf(file, property.key))
          )
        return [{ node: property.key, text: name, write }]
      })
    }

    case "MemberExpression": {
      const key = node.computed ? value(node.property) : keyOf(node.property)
      return isKnown(key)
        ? go(node.object, [key as string | number, ...path])
        : []
    }

    case "ConditionalExpression": {
      const isOn = isTruthy(value(node.test))
      if (isOn !== null) return go(isOn ? node.consequent : node.alternate)
      return [...go(node.consequent), ...go(node.alternate)]
    }

    case "LogicalExpression": {
      const left = value(node.left)
      if (isTruthy(left) === null) return [...go(node.left), ...go(node.right)]
      if (staysLeft(node.operator, left)) return go(node.left)
      return node.operator === "&&"
        ? go(node.right)
        : [...go(node.left).filter((each) => !isPiece(each)), ...go(node.right)]
    }

    case "BinaryExpression":
      return node.operator === "+" ? [...go(node.left), ...go(node.right)] : []

    case "Identifier":
      return collectName(node, path, scene, code)

    case "CallExpression":
      return collectCall(node, scene, code)

    default:
      return []
  }
}

function collectName(
  node: Node,
  wanted: Path,
  scene: Scene,
  code: Code
): Found[] {
  const { origin, path, binding } = originOf(node, wanted, scene, code)
  const names = binding ? [{ node, path, binding, scene }] : []
  if (origin.kind === "value") {
    const full = [...origin.path, ...path]
    return foundAlong(collect(origin.node, full, origin.scene, code), { names })
  }
  if (origin.kind === "item") {
    if (origin.index === null) return []
    const { list } = origin
    const full = [origin.index, ...origin.path, ...path]
    const found = collect(list, full, origin.scene, code)
    return foundAlong(found, { names, lists: [list] })
  }
  const [name, ...rest] =
    origin.kind === "prop" ? [...origin.path, ...path] : []
  const jsx = scene.component?.jsx
  if (name === undefined || rest.length > 0 || !jsx) return []

  const usage = code.sceneOf(jsx)
  const { openingElement: open } = usage.element
  const attribute = open.attributes.findLast(
    (each) => is.JSXAttribute(each) && each.name.name === name
  )
  if (is.JSXAttribute(attribute) && attribute.value) {
    const { value } = attribute
    const inside = is.JSXExpressionContainer(value) ? value.expression : value
    const goal = { from: ANY, to: "" }
    const start = { site: usage, path: [name], goal }
    return foundAlong(collect(inside, [], usage, code), { names, start })
  }
  const add = (classes: string) =>
    writeProp(usage, [name], { from: undefined, to: classes }, code)
  return foundAlong([{ add }], { names })
}

function collectCall(node: CallExpression, scene: Scene, code: Code): Found[] {
  const callee = unwrap(node.callee) as Node
  if (is.StaticMemberExpression(callee)) {
    // `[…].filter(Boolean).join(" ")`
    return /^(?:join|filter)$/.test(methodOf(node) ?? "")
      ? collect(callee.object, [], scene, code)
      : []
  }
  if (!is.Identifier(callee)) return []
  if (JOINERS.test(callee.name)) {
    return node.arguments.flatMap((each) => collect(each, [], scene, code))
  }
  const { origin, binding } = originOf(callee, [], scene, code)
  if (origin.kind !== "value") return []
  const made = unwrap(origin.node) as Node
  const isVariants =
    is.CallExpression(made) &&
    is.Identifier(made.callee) &&
    made.callee.name === "cva"
  if (!isVariants) return []
  const names = binding ? [{ node: callee, path: [], binding, scene }] : []
  return foundAlong(
    collectVariants(made, node.arguments[0], origin.scene, scene, code),
    { names }
  )
}

/** `cva(base, { variants, compoundVariants, defaultVariants })` */
function collectVariants(
  made: CallExpression,
  chosen: Node | undefined,
  scene: Scene,
  caller: Scene,
  code: Code
): Found[] {
  const [base, config] = made.arguments as (Node | undefined)[]
  const found = base ? collect(base, [], scene, code) : []
  const given = (name: string) =>
    chosen ? read(chosen, [name], caller, code) : undefined

  if (config) {
    const choice = (name: string) => {
      const own = given(name)
      return own === undefined
        ? read(config, ["defaultVariants", name], scene, code)
        : own
    }
    const variants = read(config, ["variants"], scene, code)
    for (const [name, options] of Object.entries(Object(variants))) {
      const option = choice(name)
      if (option === null || option === undefined) continue
      const possible = isKnown(option)
        ? [String(option)]
        : Object.keys(Object(options))
      for (const each of possible) {
        found.push(...collect(config, ["variants", name, each], scene, code))
      }
    }
    const compounds = read(config, ["compoundVariants"], scene, code)
    for (const [i, compound] of Object.entries(Object(compounds))) {
      const isOn = Object.entries(Object(compound)).every(
        ([name, wanted]) =>
          /^class(?:Name)?$/.test(name) ||
          [wanted]
            .flat()
            .map(String)
            .includes(String(choice(name)))
      )
      if (!isOn) continue
      for (const name of ["class", "className"]) {
        const path = ["compoundVariants", Number(i), name]
        found.push(...collect(config, path, scene, code))
      }
    }
  }
  for (const name of ["class", "className"]) {
    if (chosen) found.push(...collect(chosen, [name], caller, code))
  }
  return found
}
