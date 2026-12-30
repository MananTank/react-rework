import { Fragment, type MouseEvent } from "react"
import { hasDisk } from "../engine/disk.ts"
import { preview } from "../engine/inspect.ts"
import type { Change } from "../engine/overrides.ts"
import type { CodeSpot, Use } from "../server/protocol.ts"
import type { Outcome } from "../engine/save-changes.ts"
import {
  changesPrompt,
  saveChanges,
  undoChange,
  undoEverything,
  usePuppet,
  viewFile,
} from "../store.ts"
import { CopyButton } from "./copy-button.tsx"
import { Icon } from "./icons.tsx"
import { CopyCss } from "./spacing/copy-css.tsx"

export function ChangesView() {
  const { changes, outcomes } = usePuppet()
  const saved = [...outcomes].filter(([, { kind }]) => kind === "saved")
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
              undoChange(change)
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
          {changes.some((change) => change.kind === "spacing") && <CopyCss />}
          <CopyButton label="Copy Prompt" text={changesPrompt} />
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
  return (
    <div className="change-text">
      <p>
        {change.component} <b>{change.label}</b>
        {change.kind === "spacing"
          ? ` → ${change.to}px`
          : "to" in change && ` → ${preview(change.to)}`}
        {change.kind === "spacing" &&
          change.source.instances &&
          ` · ${change.source.instances.length} instances`}
      </p>
      {outcome && (
        <p
          className="change-outcome"
          data-problem={outcome.kind !== "saved" || undefined}
          role="status"
        >
          <OutcomeText outcome={outcome} />
        </p>
      )}
      {outcome?.kind === "shared" && (
        <button
          type="button"
          className="button"
          onClick={(event) => {
            keepFocus(event)
            void saveChanges(change)
          }}
        >
          Save anyway
        </button>
      )}
    </div>
  )
}

function OutcomeText({ outcome }: { outcome: Outcome }) {
  if (outcome.kind === "shared") return <Uses uses={outcome.uses} />
  const { kind, place } = outcome
  return (
    <>
      {kind === "saved" ? "Saved" : `Not saved. ${outcome.problem}`}
      {place && (kind === "saved" ? " in " : " ")}
      {place && <PlaceLink place={place} />}
    </>
  )
}

const SHOWN_USES = 4

function Uses({ uses }: { uses: Use[] }) {
  // One left over takes as much room as saying that there's one more.
  const shown = uses.length > SHOWN_USES + 1 ? uses.slice(0, SHOWN_USES) : uses
  const more = uses.length - shown.length
  return (
    <>
      Not saved yet. This also changes{" "}
      {shown.map(({ name, place }, i) => (
        <Fragment key={`${place.file}:${place.line}:${place.column}`}>
          {i > 0 && (more === 0 && i === shown.length - 1 ? " and " : ", ")}
          {name !== shown[i - 1]?.name && `${name} `}
          <PlaceLink place={place} />
        </Fragment>
      ))}
      {more > 0 && ` and ${more} more`}.
    </>
  )
}

const PlaceLink = ({ place }: { place: CodeSpot }) => (
  <button
    type="button"
    title={place.file}
    onClick={() => viewFile({ ...place, isApp: true, frame: null })}
  >
    {place.file.split("/").at(-1)}:{place.line}
  </button>
)

/** The pressed button is about to go, and Escape needs the focus in the panel. */
const keepFocus = (event: MouseEvent) =>
  event.currentTarget
    .closest<HTMLElement>(".panel")
    ?.focus({ preventScroll: true })
