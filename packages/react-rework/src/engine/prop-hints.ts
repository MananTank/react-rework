import { type Fiber, getDisplayName } from "bippy"
import { readDefinitionSource } from "./sources.ts"

/** What a prop accepts, read from the component's own source file. */
export type PropHint = {
  type: "boolean" | "number" | "string"
  options: string[]
}
export type PropHints = Record<string, PropHint>

const hintsByType = new WeakMap<object, Promise<PropHints>>()

export function loadPropHints(fiber: Fiber): Promise<PropHints> {
  const type = fiber.type as unknown as object | null
  const name = getDisplayName(type)
  if (!type || !name) return Promise.resolve({})
  let hints = hintsByType.get(type)
  if (!hints) {
    hints = readDefinitionSource(fiber).then((source) =>
      source ? parsePropHints(source, name) : {}
    )
    hintsByType.set(type, hints)
  }
  return hints
}

const STRING = `(?:"[^"]*"|'[^']*')`
const UNION = `\\|?\\s*${STRING}(?:\\s*\\|\\s*${STRING})+`

function parsePropHints(source: string, name: string): PropHints {
  const hints: PropHints = {}
  for (const prop of destructuredProps(source, name)) {
    const hint = hintFor(source, prop)
    if (hint) hints[prop] = hint
  }
  return hints
}

function hintFor(source: string, prop: string): PropHint | null {
  const type = (pattern: string) =>
    source.match(new RegExp(`\\b${prop}\\??\\s*:\\s*(${pattern})`))?.[1]

  const options =
    literals(type(UNION)) ??
    aliasOptions(source, type(`[A-Z]\\w*\\b`)) ??
    keysOf(source, type(`keyof typeof \\w+`)?.split(" ").at(-1)) ??
    cvaOptions(source, prop)
  if (options) return { type: "string", options }

  const primitive = type(`(?:boolean|number|string)\\b`)
  return primitive ? { type: primitive as PropHint["type"], options: [] } : null
}

const literals = (union: string | undefined) =>
  union?.match(new RegExp(STRING, "g"))?.map((text) => text.slice(1, -1))

function aliasOptions(source: string, alias: string | undefined) {
  if (!alias) return undefined
  const body = source.match(
    new RegExp(`\\btype ${alias}\\s*=\\s*(${UNION}|keyof typeof \\w+)`)
  )?.[1]
  return body?.startsWith("keyof")
    ? keysOf(source, body.split(" ").at(-1))
    : literals(body)
}

function keysOf(source: string, name: string | undefined) {
  if (!name) return undefined
  const start = source.match(new RegExp(`\\bconst ${name}\\b[^={]*=\\s*\\{`))
  return start?.index === undefined
    ? undefined
    : [...entries(source, start.index + start[0].length - 1).keys()]
}

/** class-variance-authority keeps the options in `variants: { prop: {…} }`. */
function cvaOptions(source: string, prop: string) {
  for (const match of source.matchAll(/\bvariants\s*:\s*\{/g)) {
    const variants = entries(source, match.index + match[0].length - 1)
    const at = variants.get(prop)
    if (at === undefined || source[at] !== "{") continue
    const options = [...entries(source, at).keys()]
    if (options.length > 0) return options
  }
  return undefined
}

function destructuredProps(source: string, name: string): string[] {
  const start = source.search(
    new RegExp(`\\b(?:function|const|let|var)\\s+${name}\\b`)
  )
  if (start === -1) return []
  const params = source.slice(start, start + 400).match(/\(\s*\{/)
  if (params?.index === undefined) return []
  // An arrow or a body before the brace means it isn't the parameter list.
  if (/=>|\breturn\b/.test(source.slice(start, start + params.index))) {
    return []
  }
  const brace = start + params.index + params[0].length - 1
  return [...entries(source, brace).keys()]
}

/**
 * The top-level names in the braces at `open`, each with the position its
 * value starts at. Works for object literals and destructuring patterns.
 */
function entries(source: string, open: number): Map<string, number> {
  const found = new Map<string, number>()
  let depth = 0
  let expectsName = true
  for (let i = open; i < source.length; i++) {
    const char = source[i]
    if (char === "/" && source[i + 1] === "/") {
      i = source.indexOf("\n", i)
      if (i === -1) break
    } else if (char === "/" && source[i + 1] === "*") {
      i = source.indexOf("*/", i) + 1
      if (i === 0) break
    } else if (depth === 1 && expectsName && /[\w$"']/.test(char)) {
      const name = source.slice(i).match(/^(?:"([^"]*)"|'([^']*)'|([\w$-]+))/)
      if (!name) break
      i += name[0].length
      const colon = source.slice(i).match(/^\s*:\s*/)
      found.set(name[1] ?? name[2] ?? name[3], i + (colon?.[0].length ?? 0))
      expectsName = false
      i--
    } else if (char === '"' || char === "'" || char === "`") {
      i++
      while (i < source.length && source[i] !== char) {
        i += source[i] === "\\" ? 2 : 1
      }
    } else if (char === "." && depth === 1 && expectsName) {
      expectsName = false // A ...rest or ...spread has no name to offer.
    } else if ("{[(".includes(char)) {
      depth++
    } else if ("}])".includes(char)) {
      depth--
      if (depth === 0) break
    } else if (char === "," && depth === 1) {
      expectsName = true
    }
  }
  return found
}
