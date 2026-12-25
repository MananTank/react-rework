import { type ComponentProps, type PointerEvent, useRef } from "react"
import { flushSync } from "react-dom"
import { DockFace } from "./dock-face.tsx"
import type { Icon } from "./icons.tsx"
import {
  BUTTON_SIZE,
  type Dock,
  dockStyle,
  homeOf,
  nearestDock,
} from "./placement.ts"

const DRAG_THRESHOLD = 5
/** A flick carries the button this many ms further at its release speed. */
const MOMENTUM_MS = 150
const SNAP_MS = 300

type Drag = {
  home: { left: number; top: number }
  /** The pointer's position when the button is exactly at home. */
  origin: { x: number; y: number }
  down: { x: number; y: number }
  last: { x: number; y: number; time: number }
  velocity: { x: number; y: number }
  hasMoved: boolean
}

/** What a window shrinks into. It can be dragged to any edge of the screen. */
export function DockButton({
  icon,
  text,
  isUnsaved,
  label,
  isActive = false,
  dock,
  hasFocus,
  onDock,
  onHover,
  onPress,
}: {
  icon: ComponentProps<typeof Icon>["name"]
  text?: string
  isUnsaved?: boolean
  label: string
  isActive?: boolean
  dock: Dock
  hasFocus: boolean
  /** Returns where it ends up, which is beside a button already there. */
  onDock: (dock: Dock) => Dock
  onHover?: () => void
  onPress: (isKeyboard: boolean) => void
}) {
  const drag = useRef<Drag | null>(null)
  const wasDragged = useRef(false)

  const onPointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return
    const el = event.currentTarget
    el.setPointerCapture(event.pointerId)
    wasDragged.current = false

    // Caught while still snapping, it continues from where it is.
    const width = el.offsetWidth
    const home = homeOf(dock, width)
    const rect = el.getBoundingClientRect()
    const shift = {
      x: rect.left + (rect.width - width) / 2 - home.left,
      y: rect.top + (rect.height - BUTTON_SIZE) / 2 - home.top,
    }
    for (const animation of el.getAnimations()) {
      if (animation.id === "snap") animation.cancel()
    }
    el.style.translate = `${shift.x}px ${shift.y}px`

    const { clientX: x, clientY: y, timeStamp: time } = event
    drag.current = {
      home,
      origin: { x: x - shift.x, y: y - shift.y },
      down: { x, y },
      last: { x, y, time },
      velocity: { x: 0, y: 0 },
      hasMoved: false,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    const at = drag.current
    if (!at) return
    const { clientX: x, clientY: y, timeStamp: time } = event
    if (Math.hypot(x - at.down.x, y - at.down.y) >= DRAG_THRESHOLD) {
      at.hasMoved = true
    }
    if (!at.hasMoved) return
    const elapsed = time - at.last.time
    if (elapsed > 0) {
      at.velocity = {
        x: (x - at.last.x) / elapsed,
        y: (y - at.last.y) / elapsed,
      }
    }
    at.last = { x, y, time }
    event.currentTarget.style.translate = `${x - at.origin.x}px ${y - at.origin.y}px`
  }

  const onPointerEnd = (event: PointerEvent<HTMLButtonElement>) => {
    const at = drag.current
    if (!at) return
    drag.current = null
    wasDragged.current = at.hasMoved

    const el = event.currentTarget
    const from = {
      left: at.home.left + at.last.x - at.origin.x,
      top: at.home.top + at.last.y - at.origin.y,
    }
    // Holding still before letting go is a placement, not a flick.
    const isFlick = event.timeStamp - at.last.time < 80
    const carry = isFlick ? MOMENTUM_MS : 0
    const nearest = at.hasMoved
      ? nearestDock(
          from.left + at.velocity.x * carry,
          from.top + at.velocity.y * carry,
          el.offsetWidth
        )
      : dock

    const next = at.hasMoved ? flushSync(() => onDock(nearest)) : dock
    el.style.translate = ""

    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const to = homeOf(next, el.offsetWidth)
    el.animate(
      [
        { translate: `${from.left - to.left}px ${from.top - to.top}px` },
        { translate: "0px 0px" },
      ],
      { id: "snap", duration: SNAP_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" }
    )
  }

  return (
    <button
      type="button"
      className="dock-button"
      data-active={isActive || undefined}
      aria-label={label}
      title={label}
      autoFocus={hasFocus}
      style={dockStyle(dock)}
      onPointerEnter={onHover}
      // Taking focus would close whatever the page has open.
      onMouseDown={(event) => event.preventDefault()}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClick={(event) => {
        if (wasDragged.current) {
          wasDragged.current = false
          return
        }
        onPress(event.detail === 0)
      }}
    >
      <DockFace icon={icon} text={text} isUnsaved={isUnsaved} />
    </button>
  )
}
