import { useSyncExternalStore } from "react"
import { DiskError, hasDisk, readFromDisk, saveToDisk } from "./disk.ts"
import type { FileEditor } from "./file-editor.ts"
import type { DiskFile, Plan } from "../server/protocol.ts"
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

type Rewrite = (found: DiskFile) => Promise<DiskFile | null>

/** How to change each open file from outside of its editor. */
const rewriters = new Map<string, (rewrite: Rewrite) => Promise<void>>()

/** `rewrite` saves what it makes of the file on disk, or leaves it with null. */
export async function rewriteFile(file: string, rewrite: Rewrite) {
  const open = rewriters.get(file)
  if (open) await open(rewrite)
  else await rewrite(await readFromDisk(file))
}

let previews: Plan["files"] = {}
const previewers = new Set<(isFollowing: boolean) => void>()

/**
 * Shows in every open file what a plan would make of it. `isFollowing` also
 * scrolls to what's new.
 */
export function showPreviews(files: Plan["files"], isFollowing: boolean) {
  previews = files
  for (const show of previewers) show(isFollowing)
}

const unsavedListeners = new Set<() => void>()

const subscribeUnsaved = (listener: () => void) => {
  unsavedListeners.add(listener)
  return () => {
    unsavedListeners.delete(listener)
  }
}

/** Why each file with edits of its own can't be changed from outside. */
export const lockedFiles = () =>
  Object.fromEntries([...unsaved].map((file) => [file, saveFirst(file)]))

const saveFirst = (file: string) =>
  `Save your edits in ${file.split("/").at(-1)} first.`

/** Whether any of these files has edits to save. */
export const useHasUnsaved = (files: string[]) =>
  useSyncExternalStore(subscribeUnsaved, () =>
    files.some((file) => unsaved.has(file))
  )

const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault()

function setUnsaved(file: string, isDirty: boolean) {
  if (isDirty) unsaved.add(file)
  else unsaved.delete(file)
  // Only while it's needed, since it keeps the page out of the back cache.
  if (unsaved.size > 0) {
    window.addEventListener("beforeunload", warnBeforeLeaving)
  } else window.removeEventListener("beforeunload", warnBeforeLeaving)
  for (const listener of unsavedListeners) listener()
}

/** The disk has the current text. Without it, the source map has to do. */
async function readSource(location: SourceLocation) {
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

export const messageOf = (error: unknown) =>
  error instanceof DiskError ? error.message : "Something went wrong."

/**
 * One open file, wherever it shows. It outlives its window, which is gone
 * while minimized.
 */
export function createSession({
  file,
  onOpen,
  onText,
}: {
  file: string
  onOpen: (location: SourceLocation) => void
  /** Another text is on disk, which old previews aren't for. */
  onText: () => void
}) {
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

  const showPreview = (isFollowing = false) => {
    const planned = previews[file]
    const isCurrent = planned?.version === version
    editor?.preview(isCurrent ? planned.edits : [], isFollowing)
  }
  previewers.add(showPreview)

  function changeVersion(next: string) {
    if (version === next) return
    version = next
    showPreview()
    onText()
  }

  // One at a time, so a save never crosses with a read of the same file.
  let queue: Promise<unknown> = Promise.resolve()
  const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
    const turn = queue.then(task)
    queue = turn.catch(() => {})
    return turn
  }

  const load = (location: SourceLocation) =>
    inTurn(async () => {
      if (!editor) {
        const found = await readSource(location)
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
        showPreview()
        update({ status: "ready", readOnly: found.readOnly })
      } else await catchUp()
    })

  /** Goes to a line in the window. */
  async function show(location: SourceLocation) {
    const before = editor?.getDoc()
    editor?.goTo(location)
    await load(location)
    // The line may only be known in the text that just came in.
    if (!isClosed && editor?.getDoc() !== before) editor?.goTo(location)
  }

  /** Takes over what another editor saved, unless that loses edits here. */
  async function catchUp() {
    if (!editor || state.readOnly !== null) return
    const found = await readFromDisk(file).catch(() => null)
    if (found) adopt(found)
  }

  function adopt(found: DiskFile) {
    if (isClosed || found.version === version) return
    if (state.isDirty) {
      update({ notice: { kind: "conflict" } })
      return
    }
    editor?.setText(found.text)
    changeVersion(found.version)
  }

  rewriters.set(file, (rewrite) =>
    inTurn(async () => {
      if (state.isDirty) {
        throw new DiskError(saveFirst(file))
      }
      const next = await rewrite(await readFromDisk(file))
      if (next) adopt(next)
    })
  )

  const save = (isOverwriting = false) =>
    inTurn(async () => {
      if (!editor || isClosed || state.readOnly !== null) return false
      if (!state.isDirty && !isOverwriting) return true
      const doc = editor.getDoc()
      const text = editor.getText()
      let next: string
      try {
        if (isOverwriting) ({ version } = await readFromDisk(file))
        ;({ version: next } = await saveToDisk({ file, text, version }))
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
      changeVersion(next)
      return !state.isDirty
    })

  /** Drops the edits here for what's on disk. */
  const reload = () =>
    inTurn(async () => {
      try {
        const found = await readFromDisk(file)
        // Apart from each other, so the lines between the two stay known.
        editor?.discard()
        editor?.setText(found.text)
        changeVersion(found.version)
        update({ notice: null })
      } catch (error) {
        update({ notice: { kind: "error", message: messageOf(error) } })
      }
    })

  // Coming back from another editor is when the file may have changed.
  const onFocus = () => void inTurn(catchUp)
  window.addEventListener("focus", onFocus)

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getState: () => state,
    load,
    show,
    save,
    reload,
    /** Drops the edits here, and takes over what's on disk by now. */
    discard() {
      editor?.discard()
      update({ notice: null })
      void inTurn(catchUp)
    },
    dismiss: () => update({ notice: null }),
    /** Asks first when there are edits to lose. */
    canClose() {
      if (state.isDirty) update({ notice: { kind: "closing" } })
      return !state.isDirty
    },
    attach: (parent: HTMLElement) => editor?.attach(parent),
    focus: () => editor?.focus(),
    sourcesAt: (x: number, y: number) => editor?.sourcesAt(x, y) ?? [],
    openBeside: () => editor?.openBeside() ?? null,
    destroy() {
      isClosed = true
      window.removeEventListener("focus", onFocus)
      setUnsaved(file, false)
      editors.delete(file)
      rewriters.delete(file)
      previewers.delete(showPreview)
      editor?.destroy()
    },
  }
}

export const useFile = ({ subscribe, getState }: FileSession) =>
  useSyncExternalStore(subscribe, getState, getState)
