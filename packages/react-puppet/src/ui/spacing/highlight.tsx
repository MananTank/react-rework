import type { Reading } from "../../engine/spacing/geometry.ts"
import { edgesOf, Guides } from "../guides.tsx"
import { SpacingSummary } from "./summary.tsx"

function position({ left, top, width, height }: DOMRect) {
  return { left, top, width, height }
}

/** Next to the space, without leaving the page's view. */
function labelPosition({ left, top, bottom }: DOMRect) {
  const width = document.documentElement.clientWidth
  const x = `clamp(4px, ${left - 1.5}px, calc(${width}px - 100% - 4px))`
  const y =
    top < 28 && bottom + 28 <= window.innerHeight
      ? `${bottom + 5}px`
      : `max(4px, calc(${top - 5}px - 100%))`
  return { transform: `translate(${x}, ${y})` }
}

export function SpacingHighlight({
  reading,
  onDismiss,
}: {
  reading: Reading
  onDismiss?: () => void
}) {
  const { rect, related } = reading
  const active =
    rect &&
    rect.bottom >= 0 &&
    rect.right >= 0 &&
    rect.top <= window.innerHeight &&
    rect.left <= window.innerWidth
      ? rect
      : null

  return (
    <div className="spacing-overlay" aria-hidden="true">
      {related.map((item, index) => (
        <div
          key={index}
          className="highlight"
          data-related
          style={position(item)}
        />
      ))}
      {active && (
        <>
          <Guides edges={edgesOf(active)} />
          <div
            className="highlight"
            data-pinned={onDismiss ? "" : undefined}
            style={position(active)}
            onMouseDown={(event) => event.preventDefault()}
            onClick={onDismiss}
          />
          <span
            className="highlight-label spacing-label"
            style={labelPosition(active)}
          >
            <SpacingSummary reading={reading} />
          </span>
        </>
      )}
    </div>
  )
}
