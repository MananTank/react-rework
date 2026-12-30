import { Fragment, useState } from "react"
import type { Details, Field, Force } from "../engine/inspect.ts"
import { preview } from "../engine/inspect.ts"
import { usePuppet } from "../store.ts"
import { CodeSection } from "./code-section.tsx"
import type { Range } from "./controls/numbers.ts"
import { Segmented } from "./controls/segmented.tsx"
import { Select } from "./controls/select.tsx"
import { Slider } from "./controls/slider.tsx"
import { TextRow } from "./controls/text-row.tsx"
import { Section } from "./section.tsx"
import { SpacingSection } from "./spacing/section.tsx"

const OFF_ON = [
  { value: false, label: "Off" },
  { value: true, label: "On" },
]
/** Two options this short fit side by side, so they need no menu. */
const SHORT_LABEL = 8

/** Everything about the selected element, apart from what's about the page. */
export function DetailsView() {
  const { selected, details, visit, isSettled, spacing } = usePuppet()
  if (!selected || !details) return null
  const { props, states, loading, error, instances } = details
  const hasForce = !!loading.set || !!error.set || !!instances
  const { location } = selected
  // The source may still be read for more.
  const hasCode = !!location || !isSettled
  const isEmpty =
    !spacing && !props.length && !states.length && !hasForce && !hasCode

  return (
    <div className="details" role="group" aria-label={selected.name}>
      <div className="details-sections">
        {/* A slider keeps the range it started with, so each gets its own. */}
        <Fragment key={selected.id}>
          {spacing && <SpacingSection reading={spacing} />}
          {props.length > 0 && (
            <Section name="Props">
              <Fields fields={props} />
            </Section>
          )}
          {states.length > 0 && (
            <Section name="State">
              <Fields fields={states} />
            </Section>
          )}
          {hasForce && (
            <Section name="Force">
              <div className="controls">
                <ForceRow
                  label="Loading"
                  force={loading}
                  missing="No Suspense fallback above"
                />
                <ForceRow
                  label="Error"
                  force={error}
                  missing="No error boundary above"
                />
                {instances && <InstancesRow instances={instances} />}
              </div>
            </Section>
          )}
        </Fragment>
        {hasCode && <CodeSection visit={visit} location={location} />}
        {isEmpty && <p className="details-empty">Nothing to change here.</p>}
      </div>
    </div>
  )
}

const Fields = ({ fields }: { fields: Field[] }) => (
  <div className="controls">
    {fields.map((field) => (
      <FieldRow key={field.id} field={field} />
    ))}
  </div>
)

/**
 * The page answers a change a moment later. Show the change until then, which
 * is when `source` is read again.
 */
function useDraft<T>(source: object, value: T, set?: (value: T) => void) {
  const [draft, setDraft] = useState<{ source: object; value: T }>()
  return {
    value: draft?.source === source ? draft.value : value,
    onChange: (next: T) => {
      setDraft({ source, value: next })
      set?.(next)
    },
  }
}

function ForceRow({
  label,
  force,
  missing,
}: {
  label: string
  force: Force
  missing: string
}) {
  const draft = useDraft(force, force.isOn, force.set)
  const { location, boundary } = force
  if (!force.set) return <ReadonlyRow label={label} text={missing} />
  return (
    <Segmented
      label={label}
      note={
        location
          ? `${boundary} · ${location.file.split("/").at(-1)}:${location.line}`
          : boundary
      }
      options={OFF_ON}
      {...draft}
    />
  )
}

const INSTANCES: Range = { min: 1, max: 20, step: 1 }

function InstancesRow({
  instances,
}: {
  instances: NonNullable<Details["instances"]>
}) {
  const { value, onChange } = useDraft(
    instances,
    instances.count,
    instances.set
  )
  return (
    <Slider
      label="Instances"
      name="How many of it to show"
      range={INSTANCES}
      value={value}
      onChange={(next) => onChange(next ?? 1)}
    />
  )
}

function FieldRow({ field }: { field: Field }) {
  // Exactly as in the code, so it can be searched for there.
  const { label, type, options } = field
  const { value, onChange } = useDraft(field, field.value, field.set)
  const row = { label, name: label, onChange }

  if (type === "boolean") {
    return (
      <Segmented
        {...row}
        options={OFF_ON}
        value={value as boolean | undefined}
      />
    )
  }
  if (type === "number") {
    return <Slider {...row} value={value as number | undefined} />
  }
  if (type === "readonly") {
    return <ReadonlyRow {...row} text={preview(value)} />
  }

  const text = value as string | undefined
  if (options.length === 0) return <TextRow {...row} value={text} />
  const choices = options.map((option) => ({
    value: option,
    label: option,
  }))
  const isShort =
    choices.length === 2 &&
    choices.every(({ label }) => label.length <= SHORT_LABEL)
  const Choice = isShort ? Segmented<string> : Select
  return <Choice {...row} options={choices} value={text} />
}

function ReadonlyRow({
  label,
  name,
  text,
}: {
  label: string
  name?: string
  text: string
}) {
  return (
    <div className="row-control" data-readonly>
      <span className="row-label" title={name}>
        {label}
      </span>
      <span className="row-hint" title={text}>
        {text}
      </span>
    </div>
  )
}
