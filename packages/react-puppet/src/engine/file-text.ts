import { ChangeSet, EditorState, MapMode, type Text } from "@codemirror/state"
import { type Trace, traceFile } from "./traces.ts"

/** Only this one splits lines, so any other ending is kept as it is. */
export const separatorOf = (text: string) =>
  EditorState.lineSeparator.of(text.includes("\r\n") ? "\r\n" : "\n")

/** The one part that differs between two versions of a file. */
export function difference(from: Text, to: Text): ChangeSet {
  const [before, after] = [from.toString(), to.toString()]
  const shorter = Math.min(before.length, after.length)
  let start = 0
  while (start < shorter && before[start] === after[start]) start++
  let end = 0
  while (
    end < shorter - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  ) {
    end++
  }
  return ChangeSet.of(
    {
      from: start,
      to: before.length - end,
      insert: to.slice(start, after.length - end),
    },
    before.length
  )
}

/** Null once the JSX that started there is gone. */
export const follow = (changes: ChangeSet, start: number | null) =>
  start === null ? null : changes.mapPos(start, 1, MapMode.TrackAfter)

export function moveTrace(trace: Trace, changes: ChangeSet, text: Text) {
  for (const [source, start] of trace.starts) {
    trace.starts.set(source, follow(changes, start))
  }
  trace.text = text
}

/** The file may have changed since its tab was closed. */
export function traceText(file: string, text: Text): Trace {
  const trace = traceFile(file, text)
  if (!trace.text.eq(text)) {
    moveTrace(trace, difference(trace.text, text), text)
  }
  return trace
}
