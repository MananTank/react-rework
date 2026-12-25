import { useState } from "react"
import type { Details, Field, Force } from "../engine/inspect.ts"
import { preview } from "../engine/inspect.ts"
import { usePuppet } from "../store.ts"
import { formatLabel } from "./controls/format-label.ts"
import type { Range } from "./controls/numbers.ts"
import { Segmented } from "./controls/segmented.tsx"
import { Select } from "./controls/select.tsx"
import { Slider } from "./controls/slider.tsx"
import { TextRow } from "./controls/text-row.tsx"

const OFF_ON = [
  { value: false, label: "Off" },
  { value: true, label: "On" },
]
/** Two options this short fit side by side, so they need no menu. */
const SHORT_LABEL = 8

export function DetailsView({ tab }: { tab: "Props" | "State" | "Force" }) {
  const { selected, details } = usePuppet()
  if (!selected || !details) return null

  if (tab === "Force") {
    return (
      <div key={selected.id} className="controls">
        <ForceRow
          label="Loading"
          force={details.loading}
          missing="No Suspense fallback above"
        />
        <ForceRow
          label="Error"
          force={details.error}
          missing="No error boundary above"
        />
        {details.instances && <InstancesRow instances={details.instances} />}
      </div>
    )
  }

  const fields = tab === "Props" ? details.props : details.states
  return (
    // A slider keeps the range it started with, so each component gets its own.
    <div key={selected.id} className="controls">
      {fields.map((field) => (
        <FieldRow key={field.id} field={field} />
      ))}
    </div>
  )
}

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
  const { label: name, type, options } = field
  const { value, onChange } = useDraft(field, field.value, field.set)
  const row = { label: formatLabel(name), name, onChange }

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
    label: formatLabel(option),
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
