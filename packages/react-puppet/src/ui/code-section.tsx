import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { SideEditor } from "../engine/file-editor.ts"
import { type FileSession, useFile } from "../engine/file-session.ts"
import type { SourceLocation } from "../engine/sources.ts"
import {
  enterFile,
  leaveFile,
  type OpenFile,
  preload,
  usePuppet,
  viewFile,
} from "../store.ts"
import {
  highlightOnHover,
  HighlightButton,
  NoticeBar,
  SaveButton,
} from "./code-view.tsx"
import { HeaderButton } from "./header-button.tsx"
import { Section } from "./section.tsx"

/** The selected element in its file, to edit right there or in a window. */
export function CodeSection({
  visit,
  location,
}: {
  /** Another one goes to the element's line again. */
  visit: number
  /** Null while it's looked up. */
  location: SourceLocation | null
}) {
  const isOpen = !usePuppet().folded.has("Code")
  const shown = useShownFile(location, isOpen)
  const isCurrent = !!shown && shown.file.location.file === location?.file
  return (
    <Section
      name="Code"
      actions={
        <>
          {isCurrent && <SaveIfEdited session={shown.file.session} />}
          {isOpen && <HighlightButton />}
          {location && (
            <HeaderButton
              icon="window"
              label="Open in a window"
              onClick={() => viewFile(location)}
            />
          )}
        </>
      }
    >
      <div className="code-preview">
        {shown ? (
          <ShownFile
            shown={shown}
            target={isCurrent ? location : null}
            visit={visit}
          />
        ) : (
          <p className="code-note" role="status">
            Loading…
          </p>
        )}
      </div>
    </Section>
  )
}

function SaveIfEdited({ session }: { session: FileSession }) {
  return useFile(session).isDirty && <SaveButton session={session} />
}

function ShownFile({
  shown: { file, editor },
  target,
  visit,
}: {
  shown: ShownFile
  target: SourceLocation | null
  visit: number
}) {
  const { isHighlighting } = usePuppet()
  const place = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (place.current) return editor?.attach(place.current)
  }, [editor])

  // Saving brings new locations as well, which shouldn't move the code.
  const latest = useRef(target)
  useEffect(() => {
    latest.current = target
  })
  const hasTarget = target !== null
  useEffect(() => {
    if (hasTarget && latest.current) editor?.goTo(latest.current)
  }, [editor, visit, hasTarget])

  if (!editor) {
    return (
      <p className="code-note" role="status">
        The dev server has no source for this file.
      </p>
    )
  }
  return (
    <>
      <div
        ref={place}
        className="code"
        // Collapsing the panel would be a surprise in the middle of typing.
        data-takes-escape
        {...highlightOnHover(isHighlighting, editor)}
      />
      <NoticeBar session={file.session} />
    </>
  )
}

type ShownFile = {
  file: OpenFile
  /** Null when there's no source to show. */
  editor: SideEditor | null
}

/** Stays on the last file until the next one is there, so it won't flash. */
function useShownFile(location: SourceLocation | null, isOpen: boolean) {
  const [shown, setShown] = useState<ShownFile | null>(null)
  const file = location?.file
  // Folding keeps this file with its edits, but not once another one is next.
  if (!isOpen && file && shown && shown.file.location.file !== file) {
    setShown(null)
  }
  const latest = useRef(location)
  useEffect(() => {
    latest.current = location
  })

  useEffect(() => {
    const at = latest.current
    if (!file || !at || !isOpen) return
    let isCurrent = true
    const entered = enterFile(at)
    const load = async () => {
      await entered.session.load(at)
      if (!isCurrent) {
        leaveFile(entered)
        return
      }
      setShown({ file: entered, editor: entered.session.openBeside() })
      // Finds what each line made, which hovering the code outlines.
      void preload()
    }
    void load()
    return () => {
      isCurrent = false
    }
  }, [file, isOpen])

  useEffect(() => {
    if (!shown) return
    return () => {
      shown.editor?.destroy()
      leaveFile(shown.file)
    }
  }, [shown])

  return shown
}
