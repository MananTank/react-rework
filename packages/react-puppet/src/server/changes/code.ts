import {
  type Binding,
  type JSXElement,
  type Node,
  Project,
  type SourceFile,
} from "yuku"
import type { CodeSpot, ComponentSite, DiskFile, JsxSite } from "../protocol.ts"

/** The code can't take a change. Its message is meant to be shown. */
export class Refusal extends Error {
  readonly place: CodeSpot | null

  constructor(message: string, place: CodeSpot | null = null) {
    super(message)
    this.place = place
  }
}

/** Code as it runs for one component on the page. */
export type Scene = {
  file: SourceFile
  /** Null for code outside of the component, like a constant elsewhere. */
  component: ComponentSite | null
  /** The JSX that this was reached from. */
  element: JSXElement | null
  around: JsxSite["around"]
}

export type Edit = {
  file: SourceFile
  start: number
  end: number
  text: string
  /** The name of a prop or property that this adds. */
  adds?: string
}

export type Disk = {
  read: (file: string) => DiskFile
  /** The project's own file behind an import, or null when it's a library's. */
  find: (importer: string, specifier: string) => string | null
}

const OUTDATED = "The code doesn't match the page. Reload it and try again."

export type Code = ReturnType<typeof openCode>

export function openCode({ read, find }: Disk) {
  const versions = new Map<string, string>()
  const project = new Project({
    resolve: (specifier, importer) => find(importer, specifier) ?? false,
  })

  function open(path: string) {
    const known = project.files.get(path)
    if (known) return known
    let found: DiskFile
    try {
      found = read(path)
    } catch (error) {
      throw new Refusal((error as Error).message)
    }
    const { text, version } = found
    versions.set(path, version)
    return project.set(path, text.replaceAll("\r\n", "\n"), {
      preserveParens: false,
    })
  }

  /** Reads the files between an import and what it stands for. */
  function openThrough(
    importer: string,
    specifier: string,
    name: string | null,
    seen = new Set<string>()
  ) {
    const path = find(importer, specifier)
    if (!path || seen.has(path)) return
    seen.add(path)
    const file = open(path)
    for (const { kind, name: exported, ...rest } of file.exports.map(asPlain)) {
      if (kind !== "star" && exported !== name) continue
      const next = kind === "star" ? name : rest.fromName
      if (rest.specifier) openThrough(path, rest.specifier, next, seen)
      const from = rest.local?.import
      if (from) openThrough(path, from.specifier, from.name, seen)
    }
  }

  return {
    open,
    versionOf: (path: string) => versions.get(path) ?? "",

    /**
     * Where a name is declared, in whichever file. Null for a library's. For a
     * whole module, like `import * as all`, it's that member of it.
     */
    declarationOf(binding: Binding, member: string | null) {
      const { import: from, file } = binding
      if (!from) return { binding, isMember: false }
      const isMember = from.kind === "namespace"
      const name = isMember ? member : from.name
      try {
        if (file.path) openThrough(file.path, from.specifier, name)
      } catch (error) {
        // What can't be read can't be written to either.
        if (!(error instanceof Refusal)) throw error
      }
      const found = binding.definition()
      const declared =
        isMember && member !== null
          ? found?.file.resolveExport(member)?.binding
          : found?.binding
      return declared ? { binding: declared, isMember } : null
    },

    sceneOf({ file: path, start, tag, around, owner }: JsxSite) {
      const file = open(path)
      const inner = file.nodeAt(start)
      const element =
        inner && [...file.ancestors(inner)].find(isElementAt(start))
      if (!element) throw new Refusal(OUTDATED)
      const { name } = element.openingElement
      // A component can stand for a plain element, but not the other way around.
      const isPlain = name.type === "JSXIdentifier" && /^[a-z]/.test(name.name)
      if (isPlain && name.name !== tag) {
        throw new Refusal(OUTDATED, spotOf(file, start))
      }
      return { file, component: owner, element, around }
    },
  }
}

const asPlain = ({
  kind,
  name,
  local,
  specifier,
  fromName,
}: SourceFile["exports"][number]) => ({
  kind,
  name,
  local,
  specifier,
  fromName,
})

const isElementAt =
  (start: number) =>
  (node: Node): node is JSXElement =>
    node.type === "JSXElement" && node.start === start

export function spotOf(file: SourceFile, at: number): CodeSpot {
  const { line, column } = file.locate(at)
  return { file: file.path ?? "", line, column: column + 1 }
}

const MAX_SNIPPET = 40

export function snippetOf(file: SourceFile, { start, end }: Node) {
  const snippet = file.source.slice(start, end).replace(/\s+/g, " ")
  return snippet.length > MAX_SNIPPET
    ? `${snippet.slice(0, MAX_SNIPPET)}…`
    : snippet
}

export const refuse = (message: string, file: SourceFile, { start }: Node) =>
  new Refusal(message, spotOf(file, start))

/** No single piece of code has this value. */
export const refuseComputed = (file: SourceFile, node: Node) =>
  refuse(`Your code works this out: ${snippetOf(file, node)}`, file, node)

export const refuseOutdated = (file: SourceFile, node: Node) =>
  refuse(OUTDATED, file, node)

export const editOf = (
  file: SourceFile,
  { start, end }: { start: number; end: number },
  text: string
): Edit => ({ file, start, end, text })

/** The space that a line begins with, and whether a position comes after it. */
export function lineAt(text: string, at: number) {
  const start = text.lastIndexOf("\n", at - 1) + 1
  const indent = text.slice(start).match(/^[^\S\n]*/)?.[0] ?? ""
  return { indent, isFirst: start + indent.length === at }
}
