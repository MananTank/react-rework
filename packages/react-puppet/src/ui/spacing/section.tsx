import { useLayoutEffect, useRef } from "react"
import { spacingEdits } from "../../engine/spacing/edits.ts"
import type { Reading, Source } from "../../engine/spacing/geometry.ts"
import { dismissSpacing, editSpacing } from "../../store.ts"
import { Segmented } from "../controls/segmented.tsx"
import { Slider } from "../controls/slider.tsx"
import { HeaderButton } from "../header-button.tsx"
import { Section } from "../section.tsx"

export function SpacingSection({ reading }: { reading: Reading }) {
  const body = useRef<HTMLDivElement>(null)
  // It's the first section, and the others may be scrolled past it.
  useLayoutEffect(() => {
    body.current?.closest(".details-sections")?.scrollTo(0, 0)
  }, [])
  const { sources } = reading.space
  const isAlone = sources.every(({ element }) => element === sources[0].element)
  return (
    <Section
      name="Spacing"
      actions={
        <HeaderButton
          icon="close"
          label="Dismiss spacing"
          onClick={dismissSpacing}
        />
      }
    >
      <div ref={body} className="spacing-body">
        <div className="controls">
          {sources.map((source, index) => (
            <SourceRows
              key={`${index}-${source.property}-${source.initial}`}
              source={source}
              isAlone={isAlone}
              value={reading.values[index]}
            />
          ))}
        </div>
        {reading.hint && <p>{reading.hint}</p>}
      </div>
    </Section>
  )
}

const sizing = [
  { value: false, label: "Auto" },
  { value: true, label: "Fixed" },
]

function SourceRows({
  source,
  isAlone,
  value,
}: {
  source: Source
  /** Whether the space comes from one element, which the header names. */
  isAlone: boolean
  value: number
}) {
  const { element, property, initial } = source
  const automatic =
    source.autoMargin || source.freezeFlex || source.distribution
  const min = initial < 0 ? -Math.max(64, -initial * 2) : 0
  const max = Math.max(64, Math.ceil(initial / 32) * 64, Math.ceil(value))
  const step = Number.isInteger(initial) ? 1 : 0.1
  return (
    <>
      <Slider
        label={isAlone ? property : `${element.localName} ${property}`}
        name={property}
        // Measured on the page, so it can have more decimals than are useful.
        value={Math.round(value * 10) / 10}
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
    </>
  )
}
