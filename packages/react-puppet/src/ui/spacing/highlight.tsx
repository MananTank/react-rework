import { useEffectEvent, useLayoutEffect, useRef } from "react"
import type { Reading } from "../../engine/spacing/geometry.ts"
import { glide, leaveGlide, startGlide } from "../glide.ts"
import { type Edges, Guides } from "../guides.tsx"
import { SpacingSummary } from "./summary.tsx"

/** Moves the overlay's edges by variables, so its label and guides follow. */
function useHighlightMotion(target: DOMRect | null, animate: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const shouldAnimate = useEffectEvent(() => animate)
  const isShown = target !== null
  const { left = 0, top = 0, width = 0, height = 0 } = target ?? {}

  useLayoutEffect(() => {
    const overlay = ref.current
    if (!overlay || !isShown) return
    const to = { left, top, width, height }
    startGlide(to, shouldAnimate())
    let frame = 0
    const draw = () => {
      const { box, isMoving } = glide(to)
      const x = box.left - left
      const y = box.top - top
      const { style } = overlay
      style.setProperty("--left", `${x}px`)
      style.setProperty("--top", `${y}px`)
      style.setProperty("--right", `${x + box.width - width}px`)
      style.setProperty("--bottom", `${y + box.height - height}px`)
      if (isMoving) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      leaveGlide()
    }
  }, [isShown, left, top, width, height])
  return ref
}

function position({ left, top, width, height }: DOMRect) {
  return { left, top, width, height }
}

// The same edges as the guides, so they arrive together.
function movingPosition({ left, top, width, height }: DOMRect) {
  return {
    left: `calc(${left}px + var(--left))`,
    top: `calc(${top}px + var(--top))`,
    width: `calc(${width}px + var(--right) - var(--left))`,
    height: `calc(${height}px + var(--bottom) - var(--top))`,
  }
}

const movingEdges = ({ left, top, right, bottom }: DOMRect): Edges => ({
  "--x1": `calc(${left}px + var(--left))`,
  "--y1": `calc(${top}px + var(--top))`,
  "--x2": `calc(${right}px + var(--right))`,
  "--y2": `calc(${bottom}px + var(--bottom))`,
})

// Follow the moving edges without scaling the text or clipping it to the gap.
function labelPosition({ left, top, bottom }: DOMRect) {
  const width = document.documentElement.clientWidth
  const x = `clamp(4px, calc(${left - 1.5}px + var(--left)), calc(${width}px - 100% - 4px))`
  const y =
    top < 28 && bottom + 28 <= window.innerHeight
      ? `calc(${bottom}px + var(--bottom) + 5px)`
      : `max(4px, calc(${top}px + var(--top) - 100% - 5px))`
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
  const ref = useHighlightMotion(active, !!reading.animate)

  return (
    <div ref={ref} className="spacing-overlay" aria-hidden="true">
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
          <Guides edges={movingEdges(active)} />
          <div
            className="highlight"
            data-pinned={onDismiss ? "" : undefined}
            style={movingPosition(active)}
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
