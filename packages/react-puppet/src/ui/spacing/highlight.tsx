import { useEffectEvent, useLayoutEffect, useRef } from "react"
import type { Reading } from "../../engine/spacing/geometry.ts"
import { SpacingSummary } from "./summary.tsx"

// Keep the animation separate from the measured hit area. Interruptions start
// at the last painted rectangle, even if the pointer skipped several targets.
function useHighlightMotion(target: DOMRect | null, animate: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const painted = useRef<DOMRect | null>(null)
  const shouldAnimate = useEffectEvent(() => animate)
  const { left = 0, top = 0, width = 0, height = 0 } = target ?? {}

  useLayoutEffect(() => {
    const overlay = ref.current
    if (!overlay) return
    const to = new DOMRect(left, top, width, height)
    const from = painted.current
    const start = performance.now()
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    const finish = () => {
      painted.current = to
      overlay.removeAttribute("style")
    }
    if (
      !shouldAnimate() ||
      !from ||
      reduced.matches ||
      !from.width ||
      !from.height ||
      !width ||
      !height
    ) {
      finish()
      return
    }

    const style = overlay.style
    style.setProperty("--paint-width", Math.max(from.width, width) + "px")
    style.setProperty("--paint-height", Math.max(from.height, height) + "px")
    let frame = 0
    const draw = (now: number) => {
      const t = Math.max(0, (now - start) / 140)
      if (t >= 1 || reduced.matches) {
        finish()
        return
      }
      const remaining = (1 - t) ** 3
      const dx = (from.left - to.left) * remaining
      const dy = (from.top - to.top) * remaining
      const dw = (from.width - to.width) * remaining
      const dh = (from.height - to.height) * remaining
      painted.current = new DOMRect(
        to.left + dx,
        to.top + dy,
        to.width + dw,
        to.height + dh
      )
      style.setProperty("--left", dx + "px")
      style.setProperty("--top", dy + "px")
      style.setProperty("--right", dx + dw + "px")
      style.setProperty("--bottom", dy + dh + "px")
      style.setProperty("--sx", String(1 + dw / to.width))
      style.setProperty("--sy", String(1 + dh / to.height))
      frame = requestAnimationFrame(draw)
    }
    draw(start)
    return () => cancelAnimationFrame(frame)
  }, [left, top, width, height])
  return ref
}

function position({ left, top, width, height }: DOMRect) {
  return { left, top, width, height }
}

// Follow the moving edges without scaling the text or clipping it to the gap.
function labelPosition({ left, top, bottom }: DOMRect) {
  const width = document.documentElement.clientWidth
  const x = `clamp(4px, calc(${left}px + var(--left)), calc(${width}px - 100% - 4px))`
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
        <div key={index} className="spacing-related" style={position(item)} />
      ))}
      {active && (
        <>
          <div className="spacing-row-start" style={{ top: active.top }} />
          <div className="spacing-row-end" style={{ top: active.bottom }} />
          <div className="spacing-column-start" style={{ left: active.left }} />
          <div className="spacing-column-end" style={{ left: active.right }} />
          <div
            className="spacing-highlight"
            data-axis={reading.space.axis}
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
