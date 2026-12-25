import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { FileError, resolveFile } from "./project-files.ts"

const EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mts", ".mjs"]

/** The project's own file behind an import, or null when it's a library's. */
export function findImport(root: string, from: string, name: string) {
  const importer = resolveFile(root, from)
  const found = /^\.\.?(?:\/|$)/.test(name)
    ? findFile(path.resolve(path.dirname(importer), name))
    : (findAlias(root, importer, name) ?? findPackage(importer, name))
  if (!found) return null
  try {
    const top = fs.realpathSync(root)
    const file = resolveFile(root, path.relative(top, fs.realpathSync(found)))
    return path.relative(top, file).split(path.sep).join("/")
  } catch (error) {
    if (error instanceof FileError) return null
    throw error
  }
}

/** Imports can leave out the extension, or have the one it compiles to. */
function findFile(base: string) {
  const source = base.replace(/\.([mc]?)js(x?)$/, ".$1ts$2")
  const candidates = [
    base,
    source,
    `${source}x`,
    ...EXTENSIONS.map((extension) => base + extension),
    ...EXTENSIONS.map((extension) => path.join(base, `index${extension}`)),
  ]
  const isFile = (file: string) =>
    fs.statSync(file, { throwIfNoEntry: false })?.isFile()
  return candidates.find(isFile) ?? null
}

/** A workspace package is linked, so this ends up at its real files. */
function findPackage(importer: string, name: string) {
  try {
    const file = createRequire(importer).resolve(name)
    return path.isAbsolute(file) ? file : null
  } catch {
    return null
  }
}

type Aliases = {
  paths?: Record<string, string[]>
  /** The folder that `paths` start from, unless there's a `baseUrl`. */
  folder?: string
  baseUrl?: string
}

function findAlias(root: string, importer: string, name: string) {
  const config = findConfig(root, path.dirname(importer))
  if (!config) return null
  const { paths = {}, folder = root, baseUrl } = readAliases(config)
  const matches = Object.entries(paths)
    .map(([pattern, targets]) => {
      const [start, end] = pattern.split("*")
      const isMatch =
        end === undefined
          ? name === pattern
          : name.length >= start.length + end.length &&
            name.startsWith(start) &&
            name.endsWith(end)
      const rest = name.slice(start.length, name.length - (end?.length ?? 0))
      return { isMatch, start, rest, targets }
    })
    .filter(({ isMatch }) => isMatch)
    .sort((a, b) => b.start.length - a.start.length)
  for (const { rest, targets } of matches) {
    for (const target of targets) {
      const file = target.replace("*", () => rest)
      const found = findFile(path.resolve(baseUrl ?? folder, file))
      if (found) return found
    }
  }
  return baseUrl ? findFile(path.resolve(baseUrl, name)) : null
}

function findConfig(root: string, from: string) {
  const top = fs.realpathSync(root)
  for (let folder = from; ; folder = path.dirname(folder)) {
    for (const name of ["tsconfig.json", "jsconfig.json"]) {
      const file = path.join(folder, name)
      if (fs.existsSync(file)) return file
    }
    if (folder === top || folder === path.dirname(folder)) return null
  }
}

function readAliases(config: string): Aliases {
  const { extends: parents = [], compilerOptions = {} } = readConfig(config)
  const folder = path.dirname(config)
  const aliases: Aliases = {}
  for (const parent of [parents].flat()) {
    const file = findParent(config, parent)
    if (file) Object.assign(aliases, readAliases(file))
  }
  const { paths, baseUrl } = compilerOptions
  if (paths) Object.assign(aliases, { paths, folder })
  if (baseUrl) aliases.baseUrl = path.resolve(folder, baseUrl)
  return aliases
}

function findParent(config: string, name: string) {
  for (const suffix of ["", ".json", "/tsconfig.json"]) {
    const file = findPackage(config, name + suffix)
    if (file?.endsWith(".json")) return file
  }
  return null
}

type Config = {
  extends?: string | string[]
  compilerOptions?: { paths?: Record<string, string[]>; baseUrl?: string }
}

/** These may have comments and trailing commas, which JSON doesn't. */
function readConfig(file: string): Config {
  const text = fs
    .readFileSync(file, "utf8")
    .replace(/("(?:\\.|[^"\\])*")|\/\/.*|\/\*[\s\S]*?\*\//g, "$1")
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, "$1")
  try {
    return JSON.parse(text) as Config
  } catch {
    return {}
  }
}
