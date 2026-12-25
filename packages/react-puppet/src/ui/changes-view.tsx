import type { MouseEvent } from "react"
import { preview } from "../engine/inspect.ts"
import { undoEverything, usePuppet } from "../store.ts"
import { Icon } from "./icons.tsx"

export function ChangesView() {
  const { changes } = usePuppet()
  return (
    <>
      {changes.map((change) => (
        <div key={change.id} className="change">
          <span className="change-text">
            {change.component} <b>{change.label}</b>
            {"to" in change && ` → ${preview(change.to)}`}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label={`Undo ${change.component} ${change.label}`}
            title="Undo"
            onClick={(event) => {
              keepFocus(event)
              change.undo()
            }}
          >
            <Icon name="undo" />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="button reset"
        onClick={(event) => {
          keepFocus(event)
          undoEverything()
        }}
      >
        Undo all
      </button>
    </>
  )
}

/** The pressed button is about to go, and Escape needs the focus in the panel. */
const keepFocus = (event: MouseEvent) =>
  event.currentTarget
    .closest<HTMLElement>(".panel")
    ?.focus({ preventScroll: true })
