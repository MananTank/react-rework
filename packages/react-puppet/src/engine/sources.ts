import type { Fiber, ServerComponentInfo } from "bippy"
import {
  formatOwnerStack,
  getDefinitionFrameFromOwnedChild,
  getSourceContentFromSourceMap,
  getSourceFromSourceMap,
  getSourceMap,
  normalizeFileName,
  parseStack,
  type StackFrame,
  symbolicateStack,
} from "bippy/source"
import { diskRoot } from "./disk.ts"
import { linkTo } from "./editors.ts"

export type SourceLocation = {
  file: string
  line: number
  column: number
  /** False for anything that lives in node_modules. */
  isApp: boolean
  /**
   * The same spot in the bundle, whose source map has the file's text. Null
   * when it was found in the files on disk instead.
   */
  frame: StackFrame | null
}

// React prefixes the URL of a server component's frame with its environment.
const SERVER_URL = /^(?:about|rsc):\/\/React\/[^/]+\//
const PACKAGE_PATH = /node_modules|next_dist|\/next\/dist\//
// Next runs a hot update under the old bundle's URL, plus the module's id.
const HOT_URL = /\/_next(\/static\/.+\?id=.+)/

/**
 * Without `withReactPuppet`, it's known once a server frame names the build
 * folder inside the project.
 */
let projectRoot = diskRoot && `${diskRoot}/`

const locations = new Map<string, SourceLocation | null>()
/** The next update has other code at the same URL, so these go by frame. */
const hotLocations = new WeakMap<StackFrame, SourceLocation | null>()
const creationFrames = new WeakMap<Error, StackFrame | null>()
const definitionFrames = new WeakMap<object, StackFrame>()

const frameKey = (frame: StackFrame) =>
  `${frame.fileName}:${frame.lineNumber}:${frame.columnNumber}`

const isHot = ({ fileName = "" }: StackFrame) => HOT_URL.test(fileName)

/** Undefined until it's resolved, and null when it has no source. */
const lookUp = (frame: StackFrame) =>
  isHot(frame) ? hotLocations.get(frame) : locations.get(frameKey(frame))

function creationFrame(stack: Error | null | undefined) {
  if (!stack?.stack) return null
  let frame = creationFrames.get(stack)
  if (frame === undefined) {
    const frames = parseStack(formatOwnerStack(stack.stack))
    frame = frames.find(({ fileName }) => fileName) ?? null
    creationFrames.set(stack, frame)
  }
  return frame
}

/** A server component made it, so it comes with the page's data. */
export const isServerFrame = (frame: StackFrame | null) =>
  SERVER_URL.test(frame?.fileName ?? "")

/** Where the component's JSX was written. */
export const usageFrame = (fiber: Fiber) => creationFrame(fiber._debugStack)

export const serverUsageFrame = (info: ServerComponentInfo) =>
  creationFrame(info.debugStack)

/** A line inside the component's own body. */
export function definitionFrame(fiber: Fiber) {
  if (typeof fiber.type !== "function" && typeof fiber.type !== "object") {
    return null
  }
  if (!fiber.type) return null
  const known = definitionFrames.get(fiber.type)
  if (known) return known
  const frame = getDefinitionFrameFromOwnedChild(fiber)
  if (frame) definitionFrames.set(fiber.type, frame)
  return frame
}

/** Server components have no fiber, so look for JSX that one of them owns. */
export function serverDefinitionFrame(info: ServerComponentInfo, from: Fiber) {
  const queue: Fiber[] = [from]
  for (let i = 0; i < queue.length && i < 200; i++) {
    const fiber = queue[i]
    if (fiber._debugOwner === info) return usageFrame(fiber)
    for (let child = fiber.child; child; child = child.sibling) {
      queue.push(child)
    }
  }
  return null
}

export const locationOf = (frame: StackFrame | null) =>
  frame ? (lookUp(frame) ?? null) : null

export function isAppFrame(frame: StackFrame | null) {
  if (!frame) return false
  const location = lookUp(frame)
  // Without a source map the bundle URL is all there is to go on.
  return location ? location.isApp : !PACKAGE_PATH.test(frame.fileName ?? "")
}

export const isUnresolved = (frame: StackFrame | null): frame is StackFrame =>
  frame !== null && lookUp(frame) === undefined

export async function resolveFrames(frames: StackFrame[]) {
  const pending = new Map(frames.map((frame) => [frameKey(frame), frame]))
  const all = [...pending.values()]
  projectRoot ??= all.map(appFolder).find(Boolean) ?? null
  await Promise.all([
    resolveClientFrames(
      all.filter((frame) => !isServerFrame(frame) && !isHot(frame))
    ),
    resolveServerFrames(all.filter(isServerFrame)),
    resolveHotFrames(all.filter(isHot)),
  ])
  for (const frame of frames.filter(isHot)) {
    const same = pending.get(frameKey(frame)) ?? frame
    hotLocations.set(frame, hotLocations.get(same) ?? null)
  }
}

async function resolveClientFrames(frames: StackFrame[]) {
  if (frames.length === 0) return
  const resolved = await symbolicateStack(frames).catch(() => frames)
  frames.forEach((frame, i) => {
    const source = resolved[i]
    locations.set(
      frameKey(frame),
      source?.isSymbolicated && source.fileName
        ? toLocation(frame, source.fileName, source, source.isIgnoreListed)
        : null
    )
  })
}

type NextFrameResult = {
  status: string
  value?: {
    originalStackFrame?: {
      file: string | null
      line1: number | null
      column1: number | null
      ignored: boolean
    } | null
  }
}

const serverBundle = ({ fileName = "" }: StackFrame) =>
  decodeURIComponent(fileName.replace(SERVER_URL, "").replace(/\?\d+$/, ""))

// A server bundle isn't served to the browser, so Next's dev server maps it.
async function resolveServerFrames(frames: StackFrame[]) {
  const found = await askNext(frames, true)
  frames.forEach((frame, i) => locations.set(frameKey(frame), found[i]))
}

// Only the browser was sent a hot update's source map, inside of its code.
async function resolveHotFrames(frames: StackFrame[]) {
  const found = await askNext(
    frames.map((frame) => ({ ...frame, fileName: hotBundle(frame) })),
    false
  )
  frames.forEach((frame, i) => {
    const location = found[i]
    hotLocations.set(frame, location && { ...location, frame })
  })
}

/** Next's dev server knows a browser bundle by its path on disk. */
function hotBundle({ fileName = "" }: StackFrame) {
  let folder: string | undefined
  try {
    // Written out in full, since Next replaces exactly this.
    folder = process.env.__NEXT_DIST_DIR
  } catch {
    // Without a bundler that does, there's no `process` either.
  }
  return `file://${folder ?? ""}${fileName.match(HOT_URL)?.[1] ?? ""}`
}

async function askNext(
  frames: StackFrame[],
  isServer: boolean
): Promise<(SourceLocation | null)[]> {
  if (frames.length === 0) return []
  const body = {
    frames: frames.map((frame) => ({
      file: isServer ? serverBundle(frame) : frame.fileName,
      methodName: frame.functionName ?? "<unknown>",
      line1: frame.lineNumber ?? null,
      column1: frame.columnNumber ?? null,
      arguments: [],
    })),
    isServer,
    isEdgeServer: false,
    isAppDirectory: true,
  }
  const results: NextFrameResult[] = await fetch(
    "/__nextjs_original-stack-frames",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  )
    .then((response) => (response.ok ? response.json() : []))
    .catch(() => [])
  return frames.map((frame, i) => {
    const original = results[i]?.value?.originalStackFrame
    if (!original?.file) return null
    return toLocation(
      frame,
      fullPath(original.file, frame),
      {
        lineNumber: original.line1 ?? undefined,
        columnNumber: original.column1 ?? undefined,
      },
      original.ignored
    )
  })
}

/** The folder with the server's build in it, which is a package in a monorepo. */
const appFolder = ({ fileName = "" }: StackFrame) =>
  decodeURIComponent(fileName.match(/file:\/\/(\/.*?\/)\.next\//)?.[1] ?? "")

/** Next names a server file from the app's folder, not from the project's. */
function fullPath(file: string, frame: StackFrame) {
  const folder = appFolder(frame)
  const isRelative = !/^(?:\/|\[project\]|[a-z]+:)/i.test(file)
  if (!folder || !isRelative) return file
  const parts = (folder + file).split("/")
  const path: string[] = []
  for (const part of parts) {
    if (part === "..") path.pop()
    else if (part !== ".") path.push(part)
  }
  return path.join("/")
}

function relativePath(fileName: string) {
  const path = normalizeFileName(fileName).replace(/^(?:\[project\]|\.)\//, "")
  return projectRoot && path.startsWith(projectRoot)
    ? path.slice(projectRoot.length)
    : path
}

function toLocation(
  frame: StackFrame,
  fileName: string,
  { lineNumber = 1, columnNumber = 1 }: StackFrame,
  isIgnored = false
): SourceLocation {
  const file = relativePath(fileName)
  return {
    file,
    line: lineNumber,
    column: columnNumber,
    isApp: !isIgnored && !PACKAGE_PATH.test(file),
    frame,
  }
}

/** The original text of the file a component is defined in. */
export async function readDefinitionSource(fiber: Fiber) {
  const frame = definitionFrame(fiber)
  return frame && !isServerFrame(frame) ? readClientFile(frame) : null
}

/** The original text of a whole file, or null when its source map lacks it. */
export async function readFile({ file, frame }: SourceLocation) {
  if (!frame) return null
  return isServerFrame(frame)
    ? readServerFile(file, frame)
    : readClientFile(frame)
}

async function readClientFile(frame: StackFrame) {
  if (!frame.fileName) return null
  const map = await getSourceMap(frame.fileName).catch(() => null)
  if (!map) return null
  const original = getSourceFromSourceMap(
    map,
    frame.lineNumber ?? 1,
    frame.columnNumber ?? 0
  )
  return original?.fileName
    ? getSourceContentFromSourceMap(map, original.fileName)
    : null
}

type SourceMap = { sources?: string[]; sourcesContent?: (string | null)[] }
type SectionedMap = SourceMap & { sections?: { map: SourceMap }[] }

async function readServerFile(file: string, frame: StackFrame) {
  const filename = serverBundle(frame).replace(/^file:\/\//, "")
  const query = new URLSearchParams({ filename })
  const map: SectionedMap | null = await fetch(`/__nextjs_source-map?${query}`)
    .then((response) => (response.status === 200 ? response.json() : null))
    .catch(() => null)
  if (!map) return null
  for (const part of map.sections?.map((section) => section.map) ?? [map]) {
    const at = part.sources?.findIndex((name) => relativePath(name) === file)
    const text = at === undefined ? null : part.sourcesContent?.[at]
    if (text) return text
  }
  return null
}

export async function openInEditor(
  editor: string,
  { file, line, column }: SourceLocation
) {
  const path = file.startsWith("/") ? file : projectRoot && projectRoot + file
  if (path) {
    const link = document.createElement("a")
    link.href = linkTo(editor, { path, line, column })
    link.click()
    return
  }
  // The link needs a full path. The dev server knows it, but picks the editor.
  const next = new URLSearchParams({
    file,
    line1: String(line),
    column1: String(column),
  })
  const response = await fetch(`/__nextjs_launch-editor?${next}`)
  if (response.ok) return
  const vite = new URLSearchParams({ file: `${file}:${line}:${column}` })
  await fetch(`/__open-in-editor?${vite}`)
}
