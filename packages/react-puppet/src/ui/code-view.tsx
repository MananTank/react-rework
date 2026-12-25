import {
  type MouseEvent,
  type PointerEvent,
  useLayoutEffect,
  useRef,
} from "react"
import { type FileSession, useFile } from "../engine/file-session.ts"
import {
  closeFile,
  followPointer,
  hover,
  hoverSources,
  minimizeFile,
  type OpenFile,
  openFile,
  setHighlighting,
} from "../store.ts"
import { HeaderButton } from "./header-button.tsx"

const lastParts = (file: string, count: number) =>
  file.split("/").slice(-count).join("/")

/** Many files are called page.tsx, so those also get their folder's name. */
export function titleOf(file: string, files: OpenFile[]) {
  const name = lastParts(file, 1)
  const isShared = files.some(
    ({ location }) =>
      location.file !== file && lastParts(location.file, 1) === name
  )
  return isShared ? lastParts(file, 2) : name
}

export function CodeView({
  title,
  file: { location, isHighlighting, session },
}: {
  title: string
  file: OpenFile
}) {
  const { file } = location
  const { status, isDirty } = useFile(session)
  return (
    <>
      <header>
        <h2 title={file}>
          {title}
          {isDirty && <UnsavedDot />}
        </h2>
        {isDirty && (
          <button
            type="button"
            className="button"
            title="Save (⌘S)"
            onClick={() => void session.save()}
          >
            Save
          </button>
        )}
        <HeaderButton
          icon="highlight"
          label="Highlight on hover"
          isPressed={isHighlighting}
          onClick={() => setHighlighting(file, !isHighlighting)}
        />
        <HeaderButton
          icon="editor"
          label="Open in editor"
          onClick={() => openFile(location)}
        />
        <HeaderButton
          icon="minimize"
          label="Minimize"
          onClick={() => minimizeFile(file)}
        />
        <HeaderButton
          icon="close"
          label="Close"
          onClick={(event) => {
            if (session.canClose()) close(rootOf(event), file)
          }}
        />
      </header>
      {status === "ready" ? (
        <Editor session={session} isHighlighting={isHighlighting} />
      ) : (
        <p className="code-note" role="status">
          {status === "missing"
            ? "The dev server has no source for this file."
            : "Loading…"}
        </p>
      )}
      <NoticeBar file={file} session={session} />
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
  useLayoutEffect(
    () => (place.current ? session.attach(place.current) : undefined),
    [session]
  )
  const onHover = ({ clientX, clientY }: PointerEvent) => {
    if (isHighlighting) hoverSources(session.sourcesAt(clientX, clientY))
  }
  return (
    <div
      ref={place}
      className="code"
      data-highlighting={isHighlighting || undefined}
      // Scrolling the code moves other lines under a pointer that rests.
      onPointerOver={onHover}
      onPointerMove={(event) => {
        onHover(event)
        followPointer(event)
      }}
      onPointerLeave={() => hover([])}
    />
  )
}

const UnsavedDot = () => (
  <span className="unsaved" role="img" aria-label="Unsaved changes" />
)

/** The pressed button is about to go, and Escape needs the focus in a window. */
function close(root: Node, file: string) {
  ;(root as ShadowRoot)
    .querySelector<HTMLElement>("[data-window=tree]")
    ?.focus({ preventScroll: true })
  closeFile(file)
}

const rootOf = (event: MouseEvent) => event.currentTarget.getRootNode()

function NoticeBar({ file, session }: { file: string; session: FileSession }) {
  const { notice, readOnly } = useFile(session)
  if (!notice) return readOnly && <p className="code-bar">{readOnly}</p>

  if (notice.kind === "closing") {
    return (
      <div className="code-bar" role="alert">
        <span>Save your changes before closing?</span>
        <BarButton label="Cancel" onClick={session.dismiss} />
        <BarButton
          label="Discard"
          onClick={(event) => close(rootOf(event), file)}
        />
        <BarButton
          label="Save"
          onClick={async (event) => {
            const root = rootOf(event)
            if (await session.save()) close(root, file)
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
  onClick: (event: MouseEvent) => unknown
}) {
  return (
    <button
      type="button"
      className="button"
      onClick={(event) => void onClick(event)}
    >
      {label}
    </button>
  )
}
