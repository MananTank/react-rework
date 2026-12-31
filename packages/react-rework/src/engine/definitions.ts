import { tsxLanguage, typescriptLanguage } from "@codemirror/lang-javascript"
import { findOnDisk } from "./disk.ts"

export type Definition = { file: string; line: number; column: number }

type ReadText = (file: string) => Promise<string>

/** Where a name comes from. `*` stands for everything a module exports. */
type Origin =
  | { at: number }
  | { local: string }
  | { module: string; name: string }

type Module = {
  file: string
  text: string
  /** Its imports and top-level declarations. */
  names: Map<string, Origin>
  exports: Map<string, Origin>
  /** The modules it exports everything from. */
  passedOn: string[]
}

/**
 * Follows a component's name through imports to the line that declares it.
 * Null when that's in a library, or when the name isn't from the top level.
 */
export async function findDefinition(
  file: string,
  [name, member]: string[],
  readText: ReadText
): Promise<Definition | null> {
  // Two files that export everything from each other would go on forever.
  const seen = new Set<string>()

  const open = async (at: string) => readModule(at, await readText(at))

  const follow = async (
    module: Module,
    origin: Origin | undefined
  ): Promise<Definition | null> => {
    if (!origin) return null
    if ("at" in origin) return definitionAt(module, origin.at)
    if ("local" in origin) {
      return follow(module, module.names.get(origin.local))
    }
    const target = await findOnDisk(module.file, origin.module)
    const wanted = origin.name === "*" ? member : origin.name
    if (!target || !wanted || seen.has(`${target}:${wanted}`)) return null
    seen.add(`${target}:${wanted}`)

    const next = await open(target)
    const exported = next.exports.get(wanted)
    if (exported) return follow(next, exported)
    if (wanted === "default") return null
    for (const from of next.passedOn) {
      const found = await follow(next, { module: from, name: wanted })
      if (found) return found
    }
    return null
  }

  return follow(await open(file), { local: name })
}

function definitionAt({ file, text }: Module, at: number): Definition {
  const before = text.slice(0, at).split("\n")
  return {
    file,
    line: before.length,
    column: (before.at(-1)?.length ?? 0) + 1,
  }
}

function readModule(file: string, text: string): Module {
  // In plain TypeScript, <T> is a type and not a tag.
  const language = /\.[mc]?ts$/i.test(file) ? typescriptLanguage : tsxLanguage
  const { topNode } = language.parser.parse(text)
  const names: Module["names"] = new Map()
  const exports: Module["exports"] = new Map()
  const passedOn: string[] = []
  const textOf = ({ from, to }: { from: number; to: number }) =>
    text.slice(from, to)

  for (let node = topNode.firstChild; node; node = node.nextSibling) {
    const source = node.getChild("String")
    const module = source && textOf(source).slice(1, -1)
    const star = node.getChild("Star")

    if (node.name === "ImportDeclaration") {
      if (!module) continue
      const group = node.getChild("ImportGroup")
      for (const [name, local] of group ? pairsIn(textOf(group)) : []) {
        names.set(local, { module, name })
      }
      for (const local of node.getChildren("VariableDefinition")) {
        const isAll = star !== null && star.from < local.from
        names.set(textOf(local), { module, name: isAll ? "*" : "default" })
      }
      continue
    }

    const declared: string[] = []
    node.cursor().iterate((inner) => {
      if (inner.name === "VariableDefinition") {
        declared.push(textOf(inner))
        names.set(textOf(inner), { at: inner.from })
      }
      // Whatever is deeper belongs to a function, and not to the module.
      return /Declaration$|Pattern/.test(inner.name)
    })
    if (node.name !== "ExportDeclaration") continue

    const group = node.getChild("ExportGroup")
    const isDefault = node.getChild("default") !== null
    if (group) {
      for (const [name, exported] of pairsIn(textOf(group))) {
        exports.set(exported, module ? { module, name } : { local: name })
      }
    } else if (star && module) {
      const name = node.getChild("VariableName")
      if (name) exports.set(textOf(name), { module, name: "*" })
      else passedOn.push(module)
    } else if (isDefault) {
      const name = declared[0] ?? node.getChild("VariableName")
      if (!name) exports.set("default", { at: node.from })
      else {
        const local = typeof name === "string" ? name : textOf(name)
        exports.set("default", { local })
      }
    } else for (const name of declared) exports.set(name, { local: name })
  }
  return { file, text, names, exports, passedOn }
}

/** Reads `{ a, b as c }` as the names on the far and on the near side. */
function pairsIn(group: string) {
  return group
    .replace(/\/\/.*|\/\*[\s\S]*?\*\//g, "")
    .replace(/[{}]/g, "")
    .split(",")
    .map((item) => item.trim().replace(/^type\s+/, ""))
    .filter(Boolean)
    .map((item) => {
      const [name, as = name] = item.split(/\s+as\s+/)
      return [name, as] as const
    })
}
