// Adapted from DialKit, MIT © 2026 Josh Puckett. See LICENSE-dialkit.
import { type KeyboardEvent, useLayoutEffect, useRef } from "react"

export type Option<T> = { value: T; label: string }

const STEPS: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
}

/** Nothing is highlighted while the value isn't one of the options. */
export function Segmented<T extends string | boolean>({
  label,
  name,
  note,
  options,
  value,
  onChange,
}: {
  label: string
  name?: string
  note?: string
  options: Option<T>[]
  value: T | undefined
  onChange: (value: T) => void
}) {
  const group = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLDivElement>(null)
  const active = options.findIndex((option) => option.value === value)

  useLayoutEffect(() => {
    const button = group.current?.querySelectorAll("button")[active]
    if (!button || !pill.current) return
    pill.current.style.left = `${button.offsetLeft}px`
    pill.current.style.width = `${button.offsetWidth}px`
  }, [active])

  const choose = (index: number) => {
    const next = options[index].value
    if (next !== value) onChange(next)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key]
    if (!step) return
    event.preventDefault()
    const from = active === -1 && step === 1 ? -1 : Math.max(active, 0)
    const index = (from + step + options.length) % options.length
    event.currentTarget.querySelectorAll("button")[index]?.focus()
    choose(index)
  }

  return (
    <div className="row-control">
      <span className="row-label" title={name}>
        {label}
      </span>
      {note && <span className="row-hint">{note}</span>}
      <div
        ref={group}
        className="segmented"
        role="radiogroup"
        aria-label={label}
        title={active === -1 ? "Not set" : undefined}
        onKeyDown={onKeyDown}
      >
        <div ref={pill} className="segmented-pill" hidden={active === -1} />
        {options.map((option, index) => (
          <button
            key={option.label}
            type="button"
            role="radio"
            aria-checked={index === active}
            tabIndex={index === Math.max(active, 0) ? 0 : -1}
            onClick={() => choose(index)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
