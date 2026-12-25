"use client"

import { useId } from "react"
import { motion, useReducedMotion } from "motion/react"
import { tabStyle } from "./tab"

/** How tabs move, and what changes size with them. */
export const slide = { type: "spring", duration: 0.3, bounce: 0 } as const

/** Tabs on gray. The white behind the one that's picked slides to the next. */
export function Tabs<Name extends string>({
  legend,
  names,
  value,
  onChange,
  className = "",
}: {
  legend: string
  names: readonly Name[]
  value: Name
  onChange: (name: Name) => void
  className?: string
}) {
  const id = useId()
  const reduced = useReducedMotion()
  return (
    // Isolated, so the white can go behind every label without leaving the group.
    <fieldset className={`isolate gap-0.5 ${className}`}>
      <legend className="sr-only">{legend}</legend>
      {names.map((name) => (
        <label key={name} className={tabStyle}>
          <input
            type="radio"
            name={id}
            checked={name === value}
            onChange={() => onChange(name)}
            className="sr-only"
          />
          {name}
          {name === value && (
            <motion.span
              aria-hidden="true"
              layoutId={id}
              // Only a new tab moves it, not the page around it.
              layoutDependency={value}
              transition={reduced ? { duration: 0 } : slide}
              // Set here, so motion can keep them in shape as the width changes.
              style={{
                borderRadius: 6,
                boxShadow: "0 1px 2px rgb(0 0 0 / 0.08)",
              }}
              className="absolute inset-0 -z-10 bg-background"
            />
          )}
        </label>
      ))}
    </fieldset>
  )
}
