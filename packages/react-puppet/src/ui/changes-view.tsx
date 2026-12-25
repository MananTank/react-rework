import type { MouseEvent } from "react"
import { hasDisk } from "../engine/disk.ts"
import { preview } from "../engine/inspect.ts"
import type { Change } from "../engine/overrides.ts"
import type { Outcome } from "../engine/save-changes.ts"
import { saveChanges, undoEverything, usePuppet, viewFile } from "../store.ts"
import { Icon } from "./icons.tsx"

export function ChangesView() {
  const { changes, outcomes } = usePuppet()
  const saved = [...outcomes].filter(([, { problem }]) => problem === null)
  return (
    <>
      {changes.map((change) => (
        <div key={change.id} className="change">
          <ChangeText change={change} outcome={outcomes.get(change)} />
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
      {changes.length > 0 && (
        <div className="change-actions">
          <button
            type="button"
            className="button"
            onClick={(event) => {
              keepFocus(event)
              undoEverything()
            }}
          >
            Undo all
          </button>
          {hasDisk && (
            <button
              type="button"
              className="button"
              title="Write these into your code"
              onClick={(event) => {
                keepFocus(event)
                void saveChanges()
              }}
            >
              Save
            </button>
          )}
        </div>
      )}
      {saved.map(([change, outcome]) => (
        <div key={`saved-${change.id}`} className="change">
          <ChangeText change={change} outcome={outcome} />
        </div>
      ))}
    </>
  )
}

type ChangeTextProps = { change: Change; outcome: Outcome | undefined }

function ChangeText({ change, outcome }: ChangeTextProps) {
  const { problem = null, place = null } = outcome ?? {}
  return (
    <div className="change-text">
      <p>
        {change.component} <b>{change.label}</b>
        {"to" in change && ` → ${preview(change.to)}`}
      </p>
      {outcome && (
        <p
          className="change-outcome"
          data-problem={problem !== null || undefined}
          role="status"
        >
          {problem === null ? "Saved" : `Not saved. ${problem}`}
          {place && (problem === null ? " in " : " ")}
          {place && (
            <button
              type="button"
              title={place.file}
              onClick={() => viewFile({ ...place, isApp: true, frame: null })}
            >
              {place.file.split("/").at(-1)}:{place.line}
            </button>
          )}
        </p>
      )}
    </div>
  )
}

/** The pressed button is about to go, and Escape needs the focus in the panel. */
const keepFocus = (event: MouseEvent) =>
  event.currentTarget
    .closest<HTMLElement>(".panel")
    ?.focus({ preventScroll: true })
