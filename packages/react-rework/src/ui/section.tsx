// The look and the fold are adapted from DialKit, MIT © 2026 Josh Puckett.
// See LICENSE-dialkit.
import { type ReactNode, useId } from "react"
import { type SectionName, toggleSection, useRework } from "../store.ts"
import { Icon } from "./icons.tsx"

/** A titled block that folds. It stays folded for the next element too. */
export function Section({
  name,
  badge,
  actions,
  scrolls = true,
  children,
}: {
  name: SectionName
  badge?: ReactNode
  /** Buttons next to the title, which don't fold it. */
  actions?: ReactNode
  /** Whether it scrolls what doesn't fit. Not if the contents do so. */
  scrolls?: boolean
  children: ReactNode
}) {
  const isOpen = !useRework().folded.has(name)
  const id = useId()
  return (
    <section
      className="section"
      data-section={name}
      data-open={isOpen || undefined}
    >
      <div className="section-header">
        <h3>
          <button
            type="button"
            className="section-toggle"
            aria-expanded={isOpen}
            aria-controls={id}
            onClick={() => toggleSection(name)}
          >
            {name}
            {badge}
          </button>
        </h3>
        {actions}
        <Icon name="expand" />
      </div>
      <div id={id} className="section-body" inert={!isOpen}>
        <div className="section-content">
          {scrolls ? (
            <div className="section-scroll">
              <div className="section-fit">{children}</div>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </section>
  )
}
