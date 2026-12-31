import {
  b,
  type Expression,
  type Node,
  print as printNode,
  type SourceFile,
  type StringLiteral,
  walk,
} from "yuku"
import { is, isIdentifierName } from "yuku/utils"

type Quotes = "single" | "double"

type LiteralFields = Parameters<typeof b.Literal>[0]
type PropertyFields = Parameters<typeof b.Property>[0]
type ObjectFields = Parameters<typeof b.ObjectExpression>[0]
type AttributeFields = Parameters<typeof b.JSXAttribute>[0]

const quotesAt = (file: SourceFile, { start }: Node): Quotes =>
  file.source[start] === "'" ? "single" : "double"

/** The quotes that a string has, or else the ones of the first in its file. */
export function quotesOf(file: SourceFile, node?: Node | null): Quotes {
  if (is.StringLiteral(node)) return quotesAt(file, node)
  let quotes: Quotes = "double"
  walk(file.program, {
    Literal(first, ctx) {
      if (!is.StringLiteral(first) || is.JSXAttribute(ctx.parent)) return
      quotes = quotesAt(file, first)
      ctx.stop()
    },
  })
  return quotes
}

const print = (node: Node, quotes: Quotes = "double") =>
  printNode(node, { quotes }).code

function build(value: unknown): Expression {
  if (value === undefined) return b.Identifier({ name: "undefined" })
  if (Array.isArray(value)) {
    return b.ArrayExpression({ elements: value.map(build) })
  }
  if (typeof value !== "object" || value === null) {
    return b.Literal({ value } as LiteralFields) as Expression
  }
  const properties = Object.entries(value).map(([key, inner]) =>
    b.Property({
      kind: "init",
      key: buildKey(key),
      value: build(inner),
      computed: false,
      method: false,
      shorthand: false,
    } as PropertyFields)
  )
  return b.ObjectExpression({ properties } as ObjectFields)
}

const buildKey = (key: string) =>
  isIdentifierName(key)
    ? b.Identifier({ name: key })
    : b.Literal({ value: key })

export const printValue = (value: unknown, quotes: Quotes) =>
  print(build(value), quotes)

export const printEntry = (key: string, value: unknown, quotes: Quotes) =>
  `${print(buildKey(key), quotes)}: ${printValue(value, quotes)}`

export function printAttribute(name: string, value: unknown) {
  const attribute = (inner: AttributeFields["value"]) =>
    print(b.JSXAttribute({ name: b.JSXIdentifier({ name }), value: inner }))
  if (value === true) return attribute(null)
  return typeof value === "string" && fitsIn('"', value)
    ? attribute(b.Literal({ value } as LiteralFields) as StringLiteral)
    : attribute(b.JSXExpressionContainer({ expression: build(value) }))
}

/** Whether an attribute's quotes can hold it without anything like &amp;. */
export const fitsIn = (quote: string, value: string) =>
  !/[&\n\r]/.test(value) && !value.includes(quote)

/** What React gets for the text between two tags. */
export function cleanText(raw: string) {
  const lines = raw.split(/\r\n?|\n/)
  return lines
    .map((line, i) => {
      const start = i === 0 ? line : line.replace(/^[ \t]+/, "")
      return i === lines.length - 1 ? start : start.replace(/[ \t]+$/, "")
    })
    .filter(Boolean)
    .join(" ")
}

/** `before` and `after` are the line breaks around it. */
export const printText = (value: string, before = "", after = "") =>
  /[{}<>&\r\n]/.test(value) || cleanText(before + value + after) !== value
    ? `{${printValue(value, "double")}}`
    : value

/** Text for the inside of a template string. */
export const printChunk = (value: string) =>
  value.replace(/\\|`|\$(?=\{)/g, "\\$&")
