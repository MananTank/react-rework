import { type JSXElement, type Node, type SourceFile, walk } from "yuku"
import { is } from "yuku/utils"
import { lineAt, refuse, type Scene } from "./code.ts"
import { methodOf } from "./names.ts"

type Span = { start: number; end: number; text: string }

const LIST = "Its code makes a whole list. Edit that list's data or its code."

/** `shift` is how many children more there are around it afterwards. */
export function removal({ element, file }: Scene & { element: JSXElement }): {
  span: Span
  shift: number
} {
  if (isListItem(element, file)) throw refuse(LIST, file, element)
  // `isOpen && <Dialog />` is only there for what goes away.
  let node: Node = element
  let parent = file.parentOf(node)
  while (parent && isOnlyBranch(parent, node)) {
    node = parent
    parent = file.parentOf(node)
  }
  if (is.JSXExpressionContainer(parent) && isChild(parent, file)) node = parent
  if (isChild(node, file)) {
    return { span: cut(file.source, node), shift: -1 }
  }
  const text = is.JSXAttribute(parent) ? "{null}" : "null"
  return { span: { start: node.start, end: node.end, text }, shift: 0 }
}

/** Whether it sits right between two tags. */
function isChild(node: Node, file: SourceFile) {
  const parent = file.parentOf(node)
  return is.JSXElement(parent) || is.JSXFragment(parent)
}

/** The other side of the condition renders nothing. */
function isOnlyBranch(parent: Node, node: Node) {
  if (is.LogicalExpression(parent)) {
    return parent.operator === "&&" && parent.right === node
  }
  if (!is.ConditionalExpression(parent) || parent.test === node) return false
  const other =
    parent.consequent === node ? parent.alternate : parent.consequent
  return (
    is.NullLiteral(other) ||
    (is.BooleanLiteral(other) && !other.value) ||
    (is.Identifier(other) && other.name === "undefined")
  )
}

/** Takes the whole line when there's nothing else on it. */
function cut(source: string, { start, end }: Node): Span {
  const before = source.slice(source.lastIndexOf("\n", start - 1) + 1, start)
  const after = source.slice(end).match(/^[^\S\n]*(?:\n|$)/)
  if (!before.trim() && after) {
    return {
      start: start - before.length,
      end: end + after[0].length,
      text: "",
    }
  }
  // One of the two spaces around it goes along.
  const isSpaced = /\s$/.test(before) && /^\s/.test(source.slice(end))
  return { start: isSpaced ? start - 1 : start, end, text: "" }
}

/** What a function given to `.map()` returns, so it's made once per item. */
function isListItem(element: JSXElement, file: SourceFile) {
  for (const node of file.ancestors(element)) {
    if (node === element) continue
    if (is.JSXElement(node) || is.JSXAttribute(node)) return false
    if (!is.Function(node)) continue
    const call = file.parentOf(node)
    if (!is.CallExpression(call)) return false
    const method = methodOf(call) ?? ""
    return /^(?:map|flatMap|from)$/.test(method)
  }
  return false
}

type Repeat = {
  /** What goes around it, in pieces, since it stays where it is. */
  around: Span[]
  /** What goes right after it, given the code of each further copy. */
  after: (copies: string[]) => Span
  /** Indents each copy the same way as the first one. */
  indents: Span[]
  shift: number
}

export function repetition(
  { element, file }: Scene & { element: JSXElement },
  count: number
): Repeat {
  const { start, end } = element
  const hasKey = element.openingElement.attributes.some(
    (each) => is.JSXAttribute(each) && each.name.name === "key"
  )
  if (hasKey || isListItem(element, file)) throw refuse(LIST, file, element)
  const { source } = file
  const { indent, isFirst } = lineAt(source, start)
  const at = (position: number, text: string) => ({
    start: position,
    end: position,
    text,
  })

  if (isChild(element, file)) {
    const isAlone = isFirst && /^[^\S\n]*(?:\n|$)/.test(source.slice(end))
    const space = isAlone ? `\n${indent}` : ""
    return {
      around: [],
      after: (copies) => at(end, copies.map((copy) => space + copy).join("")),
      indents: [],
      shift: count - 1,
    }
  }
  if (is.JSXAttribute(file.parentOf(element))) {
    throw refuse("Its code only has room for one here.", file, element)
  }

  // Anywhere else has room for one, so a fragment goes around them.
  const unit = /^\t/m.test(source) ? "\t" : "  "
  const space = `\n${indent}${unit}`
  return {
    around: [at(start, `<>${space}`)],
    after: (copies) =>
      at(end, `${copies.map((copy) => space + copy).join("")}\n${indent}</>`),
    indents: linesIn(element, file).map((line) => at(line, unit)),
    shift: 0,
  }
}

/** Where its lines start, without the ones that are part of a value. */
function linesIn(element: JSXElement, { source }: SourceFile) {
  const values: Node[] = []
  walk(element, {
    Literal: (node) => void values.push(node),
    TemplateElement: (node) => void values.push(node),
  })
  const { start, end } = element
  return [...source.slice(start, end).matchAll(/\n(?=[^\n])/g)]
    .map(({ index }) => start + index + 1)
    .filter((line) =>
      values.every((value) => line <= value.start || line > value.end)
    )
}
