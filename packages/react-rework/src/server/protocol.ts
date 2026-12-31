// What the file server and the page agree on. Imports nothing, so both can use it.

/**
 * Holds "<port>:<token>:<root>". `withReactRework` has Next inline it into the
 * page. The root is what every file's path is relative to. In a monorepo that's
 * the folder around all the packages.
 */
export const ENV_NAME = "REACT_REWORK_FILES"
export const TOKEN_HEADER = "x-react-rework-token"
export const FILE_PATH = "/file"

export type DiskFile = { text: string; version: string }
/** Without a file, the import leads to a library. */
export type FoundImport = { file: string | null }
export type SaveRequest = { file: string; text: string; version: string }

export function isLoopbackHost(hostname: string) {
  return (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname === "[::1]" ||
    /^127(?:\.\d{1,3}){3}$/.test(hostname)
  )
}

/* Saving changes */

export const CHANGES_PATH = "/changes"

export type Path = (string | number)[]

/** Stands in for a value that JSON can't hold, such as a function. */
export const OPAQUE_KEY = "react-rework:opaque"

/** One component on the page, and the JSX that made it. */
export type ComponentSite = {
  props: Record<string, unknown>
  /** Null when a framework or a library renders it. */
  jsx: JsxSite | null
}

export type JsxSite = {
  file: string
  /** Where its `<` is. A line break counts as one character, even \r\n. */
  start: number
  /** The name of a plain element, and null for a component. */
  tag: string | null
  /** Its place among its siblings, then that of each element around it. */
  around: { start: number; index: number }[]
  /** The component whose code has it. */
  owner: ComponentSite | null
}

export type PropWrite = { path: Path; from?: unknown; to?: unknown }
export type SpacingSite = { jsx: JsxSite; writes: PropWrite[] }

/** The copies that have it, when it's inside of something repeated. */
type Copies = { only: { repeat: string; copies: number[] } | null }

export type ChangeRequest = { id: string; jsx: JsxSite } & (
  | ({ kind: "prop" } & PropWrite & Copies)
  | ({
      kind: "spacing"
      writes: PropWrite[]
      previewed?: SpacingSite[]
    } & Copies)
  | { kind: "removed" }
  | { kind: "instances"; to: number }
)

export type PlanRequest = {
  changes: ChangeRequest[]
  /** Compare possible spacing writes without planning a save. */
  preview?: SpacingSite[]
  /** Why a file can't be written to right now, by its path. */
  locked: Record<string, string>
  /** The changes that are fine to make, whatever else they reach. */
  confirmed: string[]
}

export type CodeSpot = { file: string; line: number; column: number }

/** Other code that gets the same value, and what it's for. */
export type Use = { name: string; place: CodeSpot }

export type ChangeResult =
  /** `shift` is how many children more there are around it afterwards. */
  | { places: CodeSpot[]; shift: number }
  | { problem: string; place: CodeSpot | null }
  /** It would change these too, so it isn't written until that's confirmed. */
  | { uses: Use[] }

export type TextEdit = { from: number; to: number; insert: string }

export type Plan = {
  results: Record<string, ChangeResult>
  /** Indices whose writes reach the same code as the first preview. */
  matches?: number[]
  /** `version` is the one that the edits are for. */
  files: Record<string, { version: string; edits: TextEdit[] }>
}
