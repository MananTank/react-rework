import { type PointerEvent, useLayoutEffect, useRef } from "react"
import { flushSync } from "react-dom"
import { type FileSession, useFile } from "../engine/file-session.ts"
import {
  closeFile,
  followPointer,
  hover,
  hoverSources,
  minimizeFiles,
  type OpenFile,
  openFile,
  setHighlighting,
  showFile,
  usePuppet,
} from "../store.ts"
import {
  ACTIVE_FILE_TAB_ID,
  CODE_PANEL_ID,
  FileTabs,
  keepFocus,
} from "./file-tabs.tsx"
import { HeaderButton } from "./header-button.tsx"
import { TREE } from "./placement.ts"

export function CodeView() {
  const { files, activeFile } = usePuppet()
  const file = files.find(({ location }) => location.file === activeFile)
  return file && <ActiveFile file={file} />
}

function ActiveFile({ file }: { file: OpenFile }) {
  const { isHighlighting } = usePuppet()
  const { location, session } = file
  const { status, isDirty } = useFile(session)
  const header = useRef<HTMLElement>(null)

  const close = (path: string, isKeyboard = false) => {
    const el = header.current
    if (!el) return
    const root = el.getRootNode() as ShadowRoot
    const hadFocus = root.activeElement?.closest("[data-window]")
    keepFocus(el)
    flushSync(() => closeFile(path))
    if (isKeyboard) root.getElementById(ACTIVE_FILE_TAB_ID)?.focus()
    if (hadFocus && !el.isConnected) {
      // Escape needs the focus in a window, and this one went with its file.
      root
        .querySelector<HTMLElement>(`[data-window=${TREE}]`)
        ?.focus({ preventScroll: true })
    }
  }

  return (
    <>
      <header ref={header}>
        <FileTabs
          active={location.file}
          onClose={({ location: { file }, session }, isKeyboard) => {
            if (session.canClose()) close(file, isKeyboard)
            // Its question shows below its own code.
            else showFile(file)
          }}
        />
        {isDirty && <SaveButton session={session} />}
        <HighlightButton />
        <HeaderButton
          icon="editor"
          label="Open in editor"
          onClick={() => openFile(location)}
        />
        <HeaderButton
          icon="minimize"
          label="Minimize"
          onClick={minimizeFiles}
        />
      </header>
      <div
        key={location.file}
        id={CODE_PANEL_ID}
        className="code-panel"
        role="tabpanel"
        aria-labelledby={ACTIVE_FILE_TAB_ID}
      >
        {status === "ready" ? (
          <Editor session={session} isHighlighting={isHighlighting} />
        ) : (
          <p className="code-note" role="status">
            {status === "missing"
              ? "The dev server has no source for this file."
              : "Loading…"}
          </p>
        )}
        <NoticeBar session={session} onClose={() => close(location.file)} />
      </div>
    </>
  )
}

function Editor({
  session,
  isHighlighting,
}: {
  session: FileSession
  isHighlighting: boolean
}) {
  const place = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = place.current
    if (!el) return
    const detach = session.attach(el)
    // Typing and Cmd+S are for the code, once its window has the focus.
    const { activeElement } = el.getRootNode() as ShadowRoot
    if (activeElement === el.closest(".panel")) session.focus()
    return detach
  }, [session])
  return (
    <div
      ref={place}
      className="code"
      {...highlightOnHover(isHighlighting, session)}
    />
  )
}

/** Outlines everything on the page that the code under the pointer made. */
export function highlightOnHover(
  isHighlighting: boolean,
  code: Pick<FileSession, "sourcesAt"> | null
) {
  const onHover = ({ clientX, clientY }: PointerEvent) => {
    if (isHighlighting) hoverSources(code?.sourcesAt(clientX, clientY) ?? [])
  }
  return {
    "data-highlighting": isHighlighting || undefined,
    // Scrolling the code moves other lines under a pointer that rests.
    onPointerOver: onHover,
    onPointerMove: (event: PointerEvent) => {
      onHover(event)
      followPointer(event)
    },
    onPointerLeave: () => hover([]),
  }
}

export function HighlightButton() {
  const { isHighlighting } = usePuppet()
  return (
    <HeaderButton
      icon="highlight"
      label="Highlight on hover"
      isPressed={isHighlighting}
      onClick={() => setHighlighting(!isHighlighting)}
    />
  )
}

export function SaveButton({ session }: { session: FileSession }) {
  return (
    <button
      type="button"
      className="button"
      title="Save (⌘S)"
      onClick={() => void session.save()}
    >
      Save
    </button>
  )
}

export function NoticeBar({
  session,
  onClose,
}: {
  session: FileSession
  /** Only for a tab, which asks before it closes. */
  onClose?: () => void
}) {
  const { notice, readOnly } = useFile(session)
  if (!notice || (notice.kind === "closing" && !onClose)) {
    return readOnly && <p className="code-bar">{readOnly}</p>
  }

  if (notice.kind === "closing") {
    return (
      <div className="code-bar" role="alert">
        <span>Save your changes before closing?</span>
        <BarButton label="Cancel" onClick={session.dismiss} />
        <BarButton label="Discard" onClick={() => onClose?.()} />
        <BarButton
          label="Save"
          onClick={async () => {
            if (await session.save()) onClose?.()
          }}
        />
      </div>
    )
  }
  if (notice.kind === "conflict") {
    return (
      <div className="code-bar" role="alert">
        <span>This file changed on disk since you opened it.</span>
        <BarButton label="Use disk version" onClick={session.reload} />
        <BarButton label="Overwrite" onClick={() => session.save(true)} />
      </div>
    )
  }
  return (
    <div className="code-bar" role="alert">
      <span>{notice.message}</span>
      <BarButton label="Try again" onClick={() => session.save()} />
    </div>
  )
}

function BarButton({
  label,
  onClick,
}: {
  label: string
  onClick: () => unknown
}) {
  return (
    <button type="button" className="button" onClick={() => void onClick()}>
      {label}
    </button>
  )
}
