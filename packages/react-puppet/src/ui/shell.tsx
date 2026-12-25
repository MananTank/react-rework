import { useFile } from "../engine/file-session.ts"
import {
  type OpenFile,
  open,
  preload,
  restoreFile,
  stopPicking,
  usePuppet,
} from "../store.ts"
import { CodeView, titleOf } from "./code-view.tsx"
import { Panel } from "./panel.tsx"
import { TREE } from "./placement.ts"
import { Surface } from "./surface.tsx"

export function Shell() {
  const { isOpen, isPicking, files } = usePuppet()
  return (
    <>
      <Surface
        id={TREE}
        label="Component tree"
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
      {files.map((file) => (
        <FileSurface
          key={file.location.file}
          file={file}
          title={titleOf(file.location.file, files)}
        />
      ))}
    </>
  )
}

function FileSurface({ file, title }: { file: OpenFile; title: string }) {
  const { isPicking } = usePuppet()
  const { isDirty } = useFile(file.session)
  const path = file.location.file
  return (
    <Surface
      id={path}
      label={`Source of ${path}`}
      icon="file"
      text={title}
      isUnsaved={isDirty}
      buttonLabel={`Show ${title}${isDirty ? ", unsaved" : ""}`}
      isExpanded={file.isOpen && !isPicking}
      takesFocus
      onPress={() => (isPicking ? stopPicking() : restoreFile(path))}
    >
      <CodeView title={title} file={file} />
    </Surface>
  )
}
