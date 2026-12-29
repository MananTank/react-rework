import { useHasUnsaved } from "../engine/file-session.ts"
import {
  open,
  preload,
  restoreFiles,
  stopPicking,
  usePuppet,
} from "../store.ts"
import { CodeView } from "./code-view.tsx"
import { Panel } from "./panel.tsx"
import { CODE, TREE } from "./placement.ts"
import { Surface } from "./surface.tsx"

export function Shell({ root }: { root: ShadowRoot }) {
  const { isOpen, isPicking, files, spacing } = usePuppet()
  return (
    <>
      <Surface
        id={TREE}
        label={spacing ? "Spacing inspector" : "Component tree"}
        icon={isPicking ? "pick" : "tree"}
        buttonLabel={isPicking ? "Stop picking (Esc)" : "Open component tree"}
        isActive={isPicking}
        // Picking shrinks every window, so nothing on the page is out of reach.
        isExpanded={isOpen && !isPicking}
        onHover={preload}
        onPress={() => (isPicking ? stopPicking() : void open())}
      >
        <Panel root={root} />
      </Surface>
      {files.length > 0 && <FileSurface />}
    </>
  )
}

function FileSurface() {
  const { isPicking, isCodeOpen } = usePuppet()
  const isUnsaved = useHasUnsaved()
  return (
    <Surface
      id={CODE}
      label="Files"
      icon="file"
      isUnsaved={isUnsaved}
      buttonLabel={isUnsaved ? "Show files, unsaved" : "Show files"}
      isExpanded={isCodeOpen && !isPicking}
      takesFocus
      onPress={() => (isPicking ? stopPicking() : restoreFiles())}
    >
      <CodeView />
    </Surface>
  )
}
