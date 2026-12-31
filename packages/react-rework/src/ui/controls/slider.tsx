// Adapted from DialKit, MIT © 2026 Josh Puckett. See LICENSE-dialkit.
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  useRef,
  useState,
} from "react"
import {
  contains,
  formatNumber,
  inferRange,
  percentOf,
  type Range,
  roundToStep,
  snapToTenth,
  stepCount,
  valueAt,
} from "./numbers.ts"

const CLICK_THRESHOLD = 3
/** Clicks near the value should still set the slider, so editing waits. */
const EDIT_DELAY_MS = 800
/** The handle fades when it gets this close to the label or the value. */
const HANDLE_ROOM = 8
const COARSE_STEPS = 10

type Press = {
  startX: number
  startY: number
  startValue: number | undefined
  bounds: DOMRect
}

export function Slider({
  label,
  name,
  value,
  unit = "",
  range: given,
  onChange,
}: {
  label: string
  name: string
  value: number | undefined
  unit?: string
  /** Guessed from the value when nothing better is known. */
  range?: Range
  onChange: (value: number | undefined) => void
}) {
  // Fixed from the first value, or the track would rescale under the pointer.
  const [range, setRange] = useState(() => given ?? inferRange(value, name))
  if (!contains(range, value)) {
    setRange(
      given && value !== undefined
        ? {
            ...given,
            min: Math.min(given.min, value),
            max: Math.max(given.max, value),
          }
        : inferRange(value, name)
    )
  }

  const track = useRef<HTMLDivElement>(null)
  const press = useRef<Press | null>(null)
  const [isPressed, setIsPressed] = useState(false)
  /** Where the pointer is during a drag, between the steps. */
  const [dragPercent, setDragPercent] = useState<number | null>(null)
  const [isSpringing, setIsSpringing] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [clear, setClear] = useState({ from: 0, to: 100 })

  const percent = dragPercent ?? percentOf(value, range)
  const isDragging = dragPercent !== null

  const change = (next: number | undefined) => {
    if (!Object.is(next, value)) onChange(next)
  }

  const measure = () => {
    const el = track.current
    if (!el) return
    const width = el.offsetWidth || 1
    const [text, number] = el.querySelectorAll<HTMLElement>(
      ".slider-label, .slider-value"
    )
    if (!text || !number) return
    setClear({
      from: ((text.offsetLeft + text.offsetWidth + HANDLE_ROOM) / width) * 100,
      to: ((number.offsetLeft - HANDLE_ROOM) / width) * 100,
    })
  }

  const percentAt = (event: PointerEvent, { bounds }: Press) =>
    Math.min(
      100,
      Math.max(0, ((event.clientX - bounds.left) / (bounds.width || 1)) * 100)
    )

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || isEditing) return
    const el = event.currentTarget
    el.setPointerCapture(event.pointerId)
    press.current = {
      startX: event.clientX,
      startY: event.clientY,
      startValue: value,
      bounds: el.getBoundingClientRect(),
    }
    measure()
    setIsPressed(true)
    setIsSpringing(false)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const at = press.current
    if (!at) return
    const moved = Math.hypot(
      event.clientX - at.startX,
      event.clientY - at.startY
    )
    if (!isDragging && moved <= CLICK_THRESHOLD) return
    const next = percentAt(event, at)
    setDragPercent(next)
    change(roundToStep(valueAt(next, range), range))
  }

  const release = () => {
    press.current = null
    setIsPressed(false)
    setDragPercent(null)
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const at = press.current
    if (!at) return
    release()
    if (isDragging) return
    const target = percentAt(event, at)
    const snapped =
      stepCount(range) <= COARSE_STEPS ? target : snapToTenth(target)
    setIsSpringing(true)
    change(roundToStep(valueAt(snapped, range), range))
  }

  const cancel = () => {
    const at = press.current
    if (!at) return
    release()
    if (isDragging) change(at.startValue)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.key === "Escape") return cancel()
    if (event.key === "Enter") setIsEditing(true)
    else {
      const next = valueForKey(event, value, range)
      if (next === undefined) return
      change(next)
    }
    setIsSpringing(false)
    event.preventDefault()
  }

  const text = formatNumber(value, range) + (value === undefined ? "" : unit)
  return (
    <div
      ref={track}
      className="slider"
      role="slider"
      tabIndex={isEditing ? -1 : 0}
      aria-label={label}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuenow={value ?? range.min}
      aria-valuetext={text}
      data-pressed={isPressed || undefined}
      data-dragging={isDragging || undefined}
      data-springing={isSpringing || undefined}
      data-dodging={percent < clear.from || percent > clear.to || undefined}
      data-unset={value === undefined || undefined}
      data-takes-escape={isDragging || undefined}
      style={{ "--at": `${percent}%` } as CSSProperties}
      onPointerEnter={measure}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancel}
      onKeyDown={onKeyDown}
    >
      <Marks range={range} />
      <div className="slider-fill" />
      <div className="slider-handle" />
      <span className="row-label slider-label" title={name}>
        {label}
      </span>
      {isEditing ? (
        <ValueInput
          label={label}
          value={value}
          onDone={(next, isKey) => {
            setIsEditing(false)
            if (next !== undefined) change(next)
            if (isKey) track.current?.focus({ preventScroll: true })
          }}
        />
      ) : (
        <Value text={text} onEdit={() => setIsEditing(true)} />
      )}
    </div>
  )
}

function Marks({ range }: { range: Range }) {
  const steps = stepCount(range)
  // A mark for every stop when there are few, otherwise one per tenth.
  const count = steps <= COARSE_STEPS ? steps : 10
  return Array.from({ length: Math.ceil(count) - 1 }, (_, i) => (
    <i
      key={i}
      className="slider-mark"
      style={{ left: `${((i + 1) / count) * 100}%` }}
    />
  ))
}

function Value({ text, onEdit }: { text: string; onEdit: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [isEditable, setIsEditable] = useState(false)
  return (
    <span
      className="slider-value"
      data-editable={isEditable || undefined}
      onPointerEnter={() => {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setIsEditable(true), EDIT_DELAY_MS)
      }}
      onPointerLeave={() => {
        clearTimeout(timer.current)
        setIsEditable(false)
      }}
      onPointerDown={(event) => {
        if (isEditable) event.stopPropagation()
        else clearTimeout(timer.current)
      }}
      onClick={() => {
        if (isEditable) onEdit()
      }}
    >
      {text}
    </span>
  )
}

function ValueInput({
  label,
  value,
  onDone,
}: {
  label: string
  value: number | undefined
  onDone: (value: number | undefined, isKey: boolean) => void
}) {
  const isDone = useRef(false)
  const finish = (text: string, isKey: boolean) => {
    // Leaving by key also blurs the field, so only the first one counts.
    if (isDone.current) return
    isDone.current = true
    const typed = Number.parseFloat(text)
    onDone(Number.isNaN(typed) ? undefined : typed, isKey)
  }
  return (
    <input
      className="slider-value slider-input"
      inputMode="decimal"
      aria-label={`${label} value`}
      defaultValue={value}
      autoFocus
      data-takes-escape
      onFocus={(event) => event.target.select()}
      onBlur={(event) => finish(event.target.value, false)}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.key === "Enter") finish(event.currentTarget.value, true)
        else if (event.key === "Escape") finish("", true)
      }}
    />
  )
}

function valueForKey(
  { key, shiftKey }: KeyboardEvent,
  value: number | undefined,
  range: Range
): number | undefined {
  if (key === "Home") return range.min
  if (key === "End") return range.max
  const steps = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
    PageUp: 10,
    PageDown: -10,
  }[key]
  if (!steps) return undefined
  const size = shiftKey && Math.abs(steps) === 1 ? steps * 10 : steps
  const from = value !== undefined && Number.isFinite(value) ? value : 0
  return roundToStep(from + size * range.step, range)
}
