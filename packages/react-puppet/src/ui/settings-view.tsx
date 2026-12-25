import { type FormEvent, useEffect, useRef, useState } from "react"
import { EDITORS, isLink, isPreset } from "../engine/editors.ts"
import { chooseEditor, usePuppet } from "../store.ts"
import { Select } from "./controls/select.tsx"

const CUSTOM = "custom"
const OPTIONS = [
  ...Object.entries(EDITORS).map(([value, { label }]) => ({ value, label })),
  { value: CUSTOM, label: "Custom…" },
]

export function SettingsView() {
  const { editor, settings } = usePuppet()
  const [isCustom, setIsCustom] = useState(!!editor && !isPreset(editor))
  const view = useRef<HTMLDivElement>(null)

  // Escape needs the focus in the panel, on the way in and on the way out.
  useEffect(() => {
    const root = view.current?.getRootNode() as ShadowRoot
    const panel = view.current?.closest<HTMLElement>(".panel")
    view.current?.querySelector("button")?.focus({ preventScroll: true })
    return () => {
      if (!root.activeElement) panel?.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div ref={view} className="tab-panel">
      <p className="setting-hint">
        {settings?.pending
          ? "Choose an editor and the file opens in it."
          : "Used by Open in editor."}
      </p>
      <div className="controls">
        <Select
          label="Editor"
          name="Editor"
          options={OPTIONS}
          value={isCustom ? CUSTOM : (editor ?? undefined)}
          onChange={(value) => {
            setIsCustom(value === CUSTOM)
            if (value !== CUSTOM) chooseEditor(value)
          }}
        />
      </div>
      {isCustom && <CustomEditor />}
    </div>
  )
}

function CustomEditor() {
  const { editor, settings } = usePuppet()
  // Coming from a preset, its link is a working example to change.
  const [link, setLink] = useState(
    editor && isPreset(editor) ? EDITORS[editor].link : (editor ?? "")
  )
  const [isInvalid, setIsInvalid] = useState(false)
  const isSaved = link.trim() === editor

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const next = link.trim()
    if (isLink(next)) chooseEditor(next)
    else setIsInvalid(true)
  }

  return (
    <form className="custom-editor" onSubmit={onSubmit}>
      <div className="controls">
        <label className="row-control text-row">
          <span className="row-label">Link</span>
          <textarea
            // Only reached by choosing Custom, and typing the link comes next.
            autoFocus
            rows={1}
            spellCheck={false}
            placeholder="editor://file{path}:{line}"
            value={link}
            aria-invalid={isInvalid}
            aria-describedby="link-hint"
            onChange={(event) => {
              setLink(event.target.value)
              setIsInvalid(false)
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
          />
        </label>
      </div>
      <p
        id="link-hint"
        className="setting-hint"
        role={isInvalid ? "alert" : undefined}
        data-invalid={isInvalid || undefined}
      >
        {isInvalid
          ? "Start with the editor's own link, like zed://, and include {path}."
          : "{path}, {line} and {column} are filled in for you."}
      </p>
      <button type="submit" className="button">
        {settings?.pending ? "Save and open" : isSaved ? "Saved" : "Save"}
      </button>
    </form>
  )
}
