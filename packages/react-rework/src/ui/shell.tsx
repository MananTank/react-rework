import { useHasUnsaved } from "../engine/file-session.ts"
import {
  open,
  preload,
  restoreFiles,
  stopPicking,
  useRework,
} from "../store.ts"
import { CodeView } from "./code-view.tsx"
import { Panel } from "./panel.tsx"
import { CODE, TREE } from "./placement.ts"
import { Surface } from "./surface.tsx"

export function Shell() {
  const { isOpen, isPicking, files } = useRework()
  return (
    <>
      <Surface
        id={TREE}
        label="React Rework"
        icon={isPicking ? "pick" : "tree"}
        buttonLabel={isPicking ? "Stop picking (Esc)" : "Open component tree"}
        isActive={isPicking}
        // Picking shrinks every window, so nothing on the page is out of reach.
        isExpanded={isOpen && !isPicking}
        onHover={preload}
        onPress={() => (isPicking ? stopPicking() : void open())}
      >
        <Panel />
      </Surface>
      {files.length > 0 && <FileSurface />}
    </>
  )
}

function FileSurface() {
  const { files, isPicking, isCodeOpen } = useRework()
  const isUnsaved = useHasUnsaved(files.map(({ location }) => location.file))
  return (
    <Surface
      id={CODE}
      label="Files"
      icon="file"
      isUnsaved={isUnsaved}
      buttonLabel={isUnsaved ? "Show files, unsaved" : "Show files"}
      isExpanded={isCodeOpen && !isPicking}
      // Unsaved edits from the panel arrive minimized, while you browse on.
      takesFocus={isCodeOpen}
      onPress={() => (isPicking ? stopPicking() : restoreFiles())}
    >
      <CodeView />
    </Surface>
  )
}
