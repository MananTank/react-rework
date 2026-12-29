import { createPortal } from "react-dom"
import { hasDisk } from "../../engine/disk.ts"
import { spacingEdits } from "../../engine/spacing/edits.ts"
import type { Reading, Source } from "../../engine/spacing/geometry.ts"
import {
  close,
  pinSpace,
  saveSpacing,
  stopSpacing,
  usePuppet,
} from "../../store.ts"
import { Segmented } from "../controls/segmented.tsx"
import { Slider } from "../controls/slider.tsx"
import { HeaderButton } from "../header-button.tsx"
import { CopyCss } from "./copy-css.tsx"
import { SpacingHighlight } from "./highlight.tsx"
import { spacingStyles } from "./styles.ts"
import { useInspection } from "./use-inspection.ts"

export default function SpacingPanel({
  root,
  pinned,
}: {
  root: ShadowRoot
  pinned: Reading | null
}) {
  const { changes, isOpen } = usePuppet()
  const { reading, change, reset } = useInspection(
    isOpen ? root.host : null,
    pinned
  )
  const changed = changes.some((change) => change.kind === "spacing")
  return (
    <>
      <style>{spacingStyles}</style>
      {isOpen &&
        reading &&
        createPortal(<SpacingHighlight reading={reading} />, root)}
      <header>
        <HeaderButton
          icon="back"
          label="Back to components"
          onClick={stopSpacing}
        />
        <h2>Spacing</h2>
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
            <HeaderButton icon="undo" label="Reset spacing" onClick={reset} />
          </>
        )}
        <HeaderButton icon="close" label="Collapse" onClick={close} />
      </header>
      <div className="spacing-panel">
        {reading ? (
          <>
            <div className="spacing-summary">
              <span>{reading.space.kind}</span>
              <span>
                {reading.text?.fontSize
                  ? `${round(reading.size / reading.text.fontSize)}×`
                  : `${round(reading.size)}px`}
              </span>
            </div>
            {reading.space.sources.map((source, index) => (
              <SourceControl
                key={`${index}-${source.property}-${source.initial}`}
                source={source}
                value={reading.values[index]}
                fontSize={reading.text?.fontSize}
                change={(value) => change(index, value)}
              />
            ))}
            {reading.text && (
              <p>
                {reading.text.count}{" "}
                {reading.text.count === 1 ? "line" : "lines"} ·{" "}
                {round(reading.text.fontSize)}px font ·{" "}
                {round(reading.size - reading.text.fontSize)}px leading
              </p>
            )}
            {reading.hint && <p>{reading.hint}</p>}
            {pinned ? (
              <button
                type="button"
                className="button"
                title="Unpin (Esc)"
                onClick={() => pinSpace(null)}
              >
                Unpin
              </button>
            ) : (
              <p>
                Click the highlighted {reading.text ? "text" : "space"} to pin
                it.
              </p>
            )}
          </>
        ) : (
          <p>
            <span className="spacing-mouse">
              Hover over a gap or text, then click to pin it.
            </span>
            <span className="spacing-touch">
              Tap a gap or text to adjust its spacing.
            </span>
          </p>
        )}
      </div>
    </>
  )
}

const round = (value: number) => Math.round(value * 100) / 100
const sizing = [
  { value: false, label: "Auto" },
  { value: true, label: "Fixed" },
]

function SourceControl({
  source,
  value,
  fontSize,
  change,
}: {
  source: Source
  value: number
  fontSize?: number
  change: (value: number | null) => void
}) {
  const { element, property, initial, origin } = source
  const automatic =
    source.autoMargin || source.freezeFlex || source.distribution
  const min = fontSize
    ? Math.min(initial, Math.floor(fontSize * 0.75))
    : initial < 0
      ? -Math.max(64, -initial * 2)
      : 0
  const max = fontSize
    ? Math.ceil(Math.max(initial * 1.5, fontSize * 2.5, value))
    : Math.max(64, Math.ceil(initial / 32) * 64, Math.ceil(value))
  const step = fontSize || !Number.isInteger(initial) ? 0.1 : 1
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
              change(Math.max(min, next))
          }}
        />
        {automatic && (
          <Segmented
            label="Sizing"
            options={sizing}
            value={spacingEdits.has(source)}
            onChange={(fixed) => change(fixed ? value : null)}
          />
        )}
      </div>
      {origin && (
        <div className="spacing-origin" title={origin.detail}>
          <span>{origin.label}</span>
          {origin.value && <span>{origin.value}</span>}
        </div>
      )}
    </div>
  )
}
