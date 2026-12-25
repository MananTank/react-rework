import { useSyncExternalStore } from "react"
import { DiskError, hasDisk, readFromDisk, saveToDisk } from "./disk.ts"
import type { FileEditor } from "./file-editor.ts"
import { readFile, type SourceLocation } from "./sources.ts"

type Notice =
  | { kind: "closing" }
  /** The file on disk isn't the one these edits started from. */
  | { kind: "conflict" }
  | { kind: "error"; message: string }

type FileState = {
  status: "loading" | "missing" | "ready"
  /** Why it can't be edited, if it can't. */
  readOnly: string | null
  isDirty: boolean
  notice: Notice | null
}

export type FileSession = ReturnType<typeof createSession>

const NO_SERVER = "Read-only. Add withReactPuppet to next.config to edit."

const unsaved = new Set<string>()

/** Every open file. Its text can be ahead of the one on disk. */
const editors = new Map<string, FileEditor>()

const readText = async (file: string) =>
  editors.get(file)?.getText() ?? (await readFromDisk(file)).text

const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault()

function setUnsaved(file: string, isDirty: boolean) {
  if (isDirty) unsaved.add(file)
  else unsaved.delete(file)
  // Only while it's needed, since it keeps the page out of the back cache.
  if (unsaved.size > 0) {
    window.addEventListener("beforeunload", warnBeforeLeaving)
  } else window.removeEventListener("beforeunload", warnBeforeLeaving)
}

/** The disk has the current text. Without it, the source map has to do. */
async function read(location: SourceLocation) {
  let readOnly = NO_SERVER
  if (hasDisk) {
    try {
      return { ...(await readFromDisk(location.file)), readOnly: null }
    } catch (error) {
      readOnly = `Read-only. ${messageOf(error)}`
    }
  }
  const text = await readFile(location).catch(() => null)
  return text === null ? null : { text, version: "", readOnly }
}

const messageOf = (error: unknown) =>
  error instanceof DiskError ? error.message : "Something went wrong."

/** One open file. It outlives its window, which is gone while minimized. */
export function createSession(
  first: SourceLocation,
  onOpen: (location: SourceLocation) => void
) {
  const { file } = first
  let state: FileState = {
    status: "loading",
    readOnly: null,
    isDirty: false,
    notice: null,
  }
  const listeners = new Set<() => void>()
  const update = (next: Partial<FileState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  let editor: FileEditor | null = null
  let version = ""
  let isClosed = false
  let sources: SourceLocation[] = []

  // One at a time, so a save never crosses with a read of the same file.
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const turn = queue.then(task)
    queue = turn.catch(() => {})
    return turn
  }

  const show = (location: SourceLocation) =>
    inTurn(async () => {
      if (!editor) {
        const found = await read(location)
        if (!found) {
          update({ status: "missing" })
          return
        }
        const { createFileEditor } = await import("./file-editor.ts")
        if (isClosed) return
        version = found.version
        editor = createFileEditor({
          file,
          text: found.text,
          isReadOnly: found.readOnly !== null,
          onDirty: (isDirty) => {
            setUnsaved(file, isDirty)
            const isClosing = state.notice?.kind === "closing"
            update({
              isDirty,
              notice: isClosing && !isDirty ? null : state.notice,
            })
          },
          onSave: () => void save(),
          readText,
          onOpen: (found) => onOpen({ ...found, isApp: true, frame: null }),
        })
        editors.set(file, editor)
        editor.trace(sources)
        update({ status: "ready", readOnly: found.readOnly })
      } else await catchUp()
      if (!isClosed) editor.goTo(location.line)
    })

  /** Takes over what another editor saved, unless that loses edits here. */
  async function catchUp() {
    if (!editor || state.readOnly !== null) return
    const found = await readFromDisk(file).catch(() => null)
    if (!found || isClosed || found.version === version) return
    if (state.isDirty) {
      update({ notice: { kind: "conflict" } })
      return
    }
    version = found.version
    editor.setText(found.text)
  }

  const save = (isOverwriting = false) =>
    inTurn(async () => {
      if (!editor || isClosed || state.readOnly !== null) return false
      if (!state.isDirty && !isOverwriting) return true
      const doc = editor.getDoc()
      const text = editor.getText()
      try {
        if (isOverwriting) ({ version } = await readFromDisk(file))
        ;({ version } = await saveToDisk({ file, text, version }))
      } catch (error) {
        const isConflict = error instanceof DiskError && error.isConflict
        update({
          notice: isConflict
            ? { kind: "conflict" }
            : { kind: "error", message: messageOf(error) },
        })
        return false
      }
      update({ notice: null })
      // Typing went on in the meantime, so that part is still unsaved.
      editor.markSaved(doc)
      return !state.isDirty
    })

  /** Drops the edits here for what's on disk. */
  const reload = () =>
    inTurn(async () => {
      try {
        const found = await readFromDisk(file)
        version = found.version
        editor?.setText(found.text)
        update({ notice: null })
      } catch (error) {
        update({ notice: { kind: "error", message: messageOf(error) } })
      }
    })

  // Coming back from another editor is when the file may have changed.
  const onFocus = () => void inTurn(catchUp)
  window.addEventListener("focus", onFocus)
  void show(first)

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getState: () => state,
    show,
    save,
    reload,
    dismiss: () => update({ notice: null }),
    /** Asks first when there are edits to lose. */
    canClose() {
      if (state.isDirty) update({ notice: { kind: "closing" } })
      return !state.isDirty
    },
    attach: (parent: HTMLElement) => editor?.attach(parent),
    /** Takes the JSX in this file that the page has something from. */
    trace(next: SourceLocation[]) {
      sources = next
      editor?.trace(next)
    },
    sourcesAt: (x: number, y: number) => editor?.sourcesAt(x, y) ?? [],
    destroy() {
      isClosed = true
      window.removeEventListener("focus", onFocus)
      setUnsaved(file, false)
      editors.delete(file)
      editor?.destroy()
    },
  }
}

export const useFile = ({ subscribe, getState }: FileSession) =>
  useSyncExternalStore(subscribe, getState, getState)
