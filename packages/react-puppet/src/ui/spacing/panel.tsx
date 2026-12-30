import { hasDisk } from "../../engine/disk.ts"
import { spacingEdits } from "../../engine/spacing/edits.ts"
import type { Reading, Source } from "../../engine/spacing/geometry.ts"
import {
  dismissSpacing,
  editSpacing,
  resetSpacing,
  saveSpacing,
  usePuppet,
} from "../../store.ts"
import { Segmented } from "../controls/segmented.tsx"
import { Slider } from "../controls/slider.tsx"
import { HeaderButton } from "../header-button.tsx"
import { Icon } from "../icons.tsx"
import { CopyCss } from "./copy-css.tsx"
import { SpacingSummary } from "./summary.tsx"

export function SpacingPanel({ reading }: { reading: Reading }) {
  const { changes } = usePuppet()
  const changed = changes.some((change) => change.kind === "spacing")
  return (
    <section className="spacing-panel" aria-label="Spacing">
      <header>
        <h2>
          <Icon name="spacing" />
          Spacing
        </h2>
        {changed && (
          <>
            <CopyCss />
            {hasDisk && (
              <button
                type="button"
                className="button"
                title="Save spacing to your code"
                onClick={saveSpacing}
              >
                Save
              </button>
            )}
            <HeaderButton
              icon="undo"
              label="Reset spacing"
              onClick={resetSpacing}
            />
          </>
        )}
        <HeaderButton
          icon="close"
          label="Dismiss spacing"
          onClick={dismissSpacing}
        />
      </header>
      <div className="spacing-body">
        <div className="spacing-summary">
          <SpacingSummary reading={reading} />
        </div>
        {reading.space.sources.map((source, index) => (
          <SourceControl
            key={`${index}-${source.property}-${source.initial}`}
            source={source}
            value={reading.values[index]}
          />
        ))}
        {reading.hint && <p>{reading.hint}</p>}
      </div>
    </section>
  )
}

const sizing = [
  { value: false, label: "Auto" },
  { value: true, label: "Fixed" },
]

function SourceControl({ source, value }: { source: Source; value: number }) {
  const { element, property, initial, origin } = source
  const automatic =
    source.autoMargin || source.freezeFlex || source.distribution
  const min = initial < 0 ? -Math.max(64, -initial * 2) : 0
  const max = Math.max(64, Math.ceil(initial / 32) * 64, Math.ceil(value))
  const step = Number.isInteger(initial) ? 1 : 0.1
  return (
    <div>
      <div className="controls">
        <Slider
          label={`${element.localName} · ${property}`}
          name={origin?.detail ?? property}
          value={value}
          unit="px"
          range={{ min, max, step }}
          onChange={(next) => {
            if (next !== undefined && Number.isFinite(next))
              editSpacing(source, Math.max(min, next))
          }}
        />
        {automatic && (
          <Segmented
            label="Sizing"
            options={sizing}
            value={spacingEdits.has(source)}
            onChange={(fixed) => editSpacing(source, fixed ? value : null)}
          />
        )}
      </div>
      {(origin || source.instances) && (
        <div className="spacing-origin" title={origin?.detail}>
          {origin && <span>{origin.label}</span>}
          {origin?.value && <span>{origin.value}</span>}
          {source.instances && <span>{source.instances.length} instances</span>}
        </div>
      )}
    </div>
  )
}
