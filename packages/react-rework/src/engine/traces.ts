import type { Text } from "@codemirror/state"
import type { SourceLocation } from "./sources.ts"

/**
 * Where the page's JSX is in a file. React keeps the line an element was first
 * made at, even after a hot update, so every edit has to move these along.
 */
export type Trace = {
  /** The text that the page runs. */
  text: Text
  /** Where the JSX of each source starts, or null once it's gone. */
  starts: Map<SourceLocation, number | null>
}

const traces = new Map<string, Trace>()
let sources: SourceLocation[] = []

export const isTracing = () => traces.size > 0

/** Begins with the first call. A later one may bring a newer text. */
export function traceFile(file: string, text: Text): Trace {
  let trace = traces.get(file)
  if (!trace) {
    trace = { text, starts: new Map() }
    traces.set(file, trace)
    trackSources(sources)
  }
  return trace
}

/** Takes the JSX of everything on the page. */
export function setSources(next: SourceLocation[]) {
  sources = next
  trackSources(next)
}

export function addSources(more: SourceLocation[]) {
  setSources([...new Set([...sources, ...more])])
}

function trackSources(from: SourceLocation[]) {
  for (const source of from) {
    const trace = traces.get(source.file)
    if (!trace) continue
    const { text, starts } = trace
    if (starts.has(source) || source.line > text.lines) continue
    const start = text.line(source.line).from + source.column - 1
    // If not, the page runs another version of this file.
    if (text.sliceString(start, start + 1) === "<") starts.set(source, start)
  }
}
