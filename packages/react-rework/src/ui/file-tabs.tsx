import { type KeyboardEvent, useLayoutEffect, useRef } from "react"
import { useFile } from "../engine/file-session.ts"
import { type OpenFile, showFile, useRework } from "../store.ts"
import { Icon } from "./icons.tsx"

export const CODE_PANEL_ID = "code-panel"
export const ACTIVE_FILE_TAB_ID = "active-file-tab"

const lastParts = (file: string, count: number) =>
  file.split("/").slice(-count).join("/")

/** Many files are called page.tsx, so those also get their folder's name. */
function titleOf(file: string, files: OpenFile[]) {
  const name = lastParts(file, 1)
  const isShared = files.some(
    ({ location }) =>
      location.file !== file && lastParts(location.file, 1) === name
  )
  return isShared ? lastParts(file, 2) : name
}

export function FileTabs({
  active,
  onClose,
}: {
  active: string
  onClose: (file: OpenFile, isKeyboard: boolean) => void
}) {
  const { files } = useRework()
  return (
    <div
      className="file-tabs"
      role="tablist"
      aria-label="Open files"
      onKeyDown={(event) => {
        const open = files.find(({ location }) => location.file === active)
        if (event.key === "Delete" && open) {
          event.preventDefault()
          onClose(open, true)
          return
        }
        const paths = files.map(({ location }) => location.file)
        stepThroughTabs(event, paths, active, showFile)
      }}
    >
      {files.map((file) => (
        <FileTab
          key={file.location.file}
          file={file}
          title={titleOf(file.location.file, files)}
          isActive={file.location.file === active}
          onClose={() => onClose(file, false)}
        />
      ))}
    </div>
  )
}

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 }

/** Arrows, Home and End move through the tabs. */
function stepThroughTabs(
  event: KeyboardEvent<HTMLElement>,
  tabs: string[],
  active: string,
  show: (tab: string) => void
) {
  const last = tabs.length - 1
  const step = STEPS[event.key]
  let index = tabs.indexOf(active)
  if (step) index = (index + step + tabs.length) % tabs.length
  else if (event.key === "Home") index = 0
  else if (event.key === "End") index = last
  else return
  event.preventDefault()
  event.currentTarget
    .querySelectorAll<HTMLElement>("[role=tab]")
    [index]?.focus()
  show(tabs[index])
}

function FileTab({
  file: { location, session },
  title,
  isActive,
  onClose,
}: {
  file: OpenFile
  title: string
  isActive: boolean
  onClose: () => void
}) {
  const { isDirty } = useFile(session)
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (isActive) box.current?.scrollIntoView({ inline: "nearest" })
  }, [isActive])

  return (
    <div
      ref={box}
      className="file-tab"
      role="presentation"
      data-active={isActive || undefined}
    >
      <button
        type="button"
        role="tab"
        id={isActive ? ACTIVE_FILE_TAB_ID : undefined}
        aria-selected={isActive}
        aria-controls={CODE_PANEL_ID}
        aria-keyshortcuts="Delete"
        tabIndex={isActive ? 0 : -1}
        title={location.file}
        onClick={(event) => {
          if (isActive) return
          keepFocus(event.currentTarget)
          showFile(location.file)
        }}
      >
        <span className="file-name">{title}</span>
        {isDirty && (
          <span className="unsaved" role="img" aria-label="Unsaved changes" />
        )}
      </button>
      <button
        type="button"
        className="file-close"
        aria-label={`Close ${title}`}
        title="Close"
        tabIndex={isActive ? 0 : -1}
        onClick={onClose}
      >
        <Icon name="close" />
      </button>
    </div>
  )
}

/**
 * The focused code or button is about to go. Its window holds the focus until
 * the next code takes it, and leaves it alone when it's on the page.
 */
export function keepFocus(el: Element) {
  const panel = el.closest<HTMLElement>(".panel")
  const { activeElement } = el.getRootNode() as ShadowRoot
  if (panel?.contains(activeElement)) panel.focus({ preventScroll: true })
}
