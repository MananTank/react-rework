// The rules are adapted from DialKit, MIT © 2026 Josh Puckett.
// See LICENSE-dialkit.
import { createHash } from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import type { DiskFile, SaveRequest } from "./protocol.ts"

const SOURCE_FILE = /\.(?:[mc]?[jt]sx?|css|mdx?)$/i
const CODE_FILE = /(?<!\.d)\.[mc]?[jt]sx?$/i
const OUTPUT_FOLDERS = new Set(["dist", "build", "out", "coverage"])
const MAX_BYTES = 2_000_000

/** Its message is meant for the page. */
export class FileError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const versionOf = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("base64url")

const isHidden = (name: string) =>
  name.startsWith(".") || name === "node_modules" || OUTPUT_FOLDERS.has(name)

/** Symlinks are followed first, since one inside the project can lead out. */
export function resolveFile(root: string, file: string) {
  const refuse = (status: number, message: string): never => {
    throw new FileError(status, message)
  }
  if (!file || path.isAbsolute(file) || file.includes("\0")) {
    return refuse(403, "This file is outside the project.")
  }
  let target: string
  try {
    target = fs.realpathSync(path.resolve(root, file))
  } catch {
    return refuse(404, "This file doesn't exist anymore.")
  }
  const parts = path.relative(fs.realpathSync(root), target).split(path.sep)
  if (parts[0] === ".." || path.isAbsolute(parts.join(path.sep))) {
    return refuse(403, "This file is outside the project.")
  }
  if (parts.some(isHidden) || !SOURCE_FILE.test(target)) {
    return refuse(403, "Only the project's own source files can be edited.")
  }
  const stat = fs.statSync(target)
  if (!stat.isFile() || stat.size > MAX_BYTES) {
    return refuse(403, "This file is too large to edit here.")
  }
  return target
}

/** The paths of all the project's code, relative to its root. */
export function listCode(root: string, folder = ""): string[] {
  const entries = fs.readdirSync(path.join(root, folder), {
    withFileTypes: true,
  })
  return entries.flatMap((entry) => {
    const file = folder ? `${folder}/${entry.name}` : entry.name
    if (isHidden(entry.name)) return []
    if (entry.isDirectory()) return listCode(root, file)
    return entry.isFile() && CODE_FILE.test(entry.name) ? [file] : []
  })
}

export function readProjectFile(root: string, file: string): DiskFile {
  const bytes = fs.readFileSync(resolveFile(root, file))
  const text = bytes.toString("utf8")
  // Saving would replace the bytes that didn't decode.
  if (!Buffer.from(text).equals(bytes)) {
    throw new FileError(403, "This file isn't UTF-8 text.")
  }
  return { text, version: versionOf(bytes) }
}

/** Refuses when the file isn't the one the page last read. */
export function saveProjectFile(
  root: string,
  { file, text, version }: SaveRequest
) {
  const bytes = Buffer.from(text)
  if (bytes.length > MAX_BYTES) {
    throw new FileError(413, "This file is too large to save here.")
  }
  const target = resolveFile(root, file)
  if (versionOf(fs.readFileSync(target)) !== version) {
    throw new FileError(409, "This file changed on disk.")
  }
  fs.writeFileSync(target, bytes)
  return { version: versionOf(bytes) }
}
