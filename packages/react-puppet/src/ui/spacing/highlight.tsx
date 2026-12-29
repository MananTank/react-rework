import { useEffectEvent, useLayoutEffect, useRef } from "react"
import type { Reading } from "../../engine/spacing/geometry.ts"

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

export function SpacingHighlight({ reading }: { reading: Reading }) {
  const { rect, text, related } = reading
  const band = text ? text.bands[Math.max(0, text.active)] : rect
  const active =
    rect &&
    band &&
    band.bottom >= 0 &&
    band.right >= 0 &&
    band.top <= window.innerHeight &&
    band.left <= window.innerWidth
      ? band
      : null
  const ref = useHighlightMotion(active, !!reading.animate)

  return (
    <div ref={ref} className="spacing-overlay" aria-hidden="true">
      {related.map((item, index) => (
        <div key={index} className="spacing-related" style={position(item)} />
      ))}
      {text && rect && (
        <>
          {text.bands.map((item, index) =>
            item !== band && item.width > 0 && item.height > 0 ? (
              <div
                key={index}
                className="spacing-leading"
                data-active={text.active < 0}
                style={position(item)}
              />
            ) : null
          )}
          <div
            className="spacing-ruler"
            data-axis="y"
            dir={text.ruler.rtl ? "rtl" : "ltr"}
            style={{
              left: text.ruler.left,
              top: text.ruler.top,
              height: text.ruler.height,
            }}
          />
        </>
      )}
      {active && !text && (
        <>
          <div className="spacing-row-start" style={{ top: active.top }} />
          <div className="spacing-row-end" style={{ top: active.bottom }} />
          <div className="spacing-column-start" style={{ left: active.left }} />
          <div className="spacing-column-end" style={{ left: active.right }} />
        </>
      )}
      {active && (!text || (active.width > 0 && active.height > 0)) && (
        <div
          className={
            text ? "spacing-highlight spacing-leading" : "spacing-highlight"
          }
          data-axis={text ? undefined : reading.space.axis}
          data-active={text ? true : undefined}
          style={position(active)}
        />
      )}
    </div>
  )
}
