// The collapse is adapted from DialKit, MIT © 2026 Josh Puckett.
// See LICENSE-dialkit.
import {
  type ComponentProps,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useEffectEvent,
  useLayoutEffect,
  useRef,
} from "react"
import { flushSync } from "react-dom"
import { DockFace } from "./dock-face.tsx"
import type { Icon } from "./icons.tsx"
import {
  BUTTON_SIZE,
  CORNER,
  type Dock,
  homeOf,
  nearestDock,
  type Placement,
  type Point,
  sizeOf,
} from "./placement.ts"

/** Above the picker and its outline. */
const BASE_LEVEL = 3
const DRAG_THRESHOLD = 4
const EDGE = 8
/** However low it's dropped, this much of the window stays usable. */
const MIN_HEIGHT = 240
const MORPH: KeyframeAnimationOptions = {
  duration: 300,
  easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  fill: "both",
}

type Drag = { x: number; y: number; rect: DOMRect; hasMoved: boolean }

export function FloatingWindow({
  id,
  label,
  icon,
  text,
  isUnsaved,
  level,
  isExpanded,
  placement,
  hasFocus,
  onMove,
  onCollapsed,
  onFront,
  onPress,
  children,
}: {
  id: string
  label: string
  /** The button's icon, which the window fades into. */
  icon: ComponentProps<typeof Icon>["name"]
  /** And its name, if it has one. */
  text?: string
  isUnsaved?: boolean
  /** Its place in the stack of windows, from the bottom. */
  level: number
  isExpanded: boolean
  placement: Placement
  hasFocus: boolean
  /** `dock` puts the button near the window's closest top corner. */
  onMove: (point: Point, dock: Dock) => void
  onCollapsed: (hadFocus: boolean) => void
  onFront: () => void
  /** Clicked while it was already shrinking into the button. */
  onPress: () => void
  children: ReactNode
}) {
  const box = useRef<HTMLElement>(null)
  const morph = useRef<Animation[]>([])
  const drag = useRef<Drag | null>(null)
  const hadFocus = useRef(false)

  const finishMorph = useEffectEvent((el: HTMLElement) => {
    if (!isExpanded) {
      onCollapsed(hadFocus.current)
      return
    }
    for (const animation of morph.current) animation.cancel()
    morph.current = []
    delete el.dataset.morphing
  })

  const startMorph = useEffectEvent((el: HTMLElement) => {
    // Read before the contents turn inert, which drops the focus.
    const { activeElement } = el.getRootNode() as ShadowRoot
    hadFocus.current = el.contains(activeElement)
    if (isExpanded && hasFocus) el.focus({ preventScroll: true })
    const animations = animateMorph(el, placement.dock, isExpanded)
    morph.current = animations
    animations[0].onfinish = () => finishMorph(el)
  })

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    // Changed its mind halfway, so it turns around from where it is.
    if (morph.current.length > 0) {
      for (const animation of morph.current) animation.reverse()
    } else {
      startMorph(el)
    }
  }, [isExpanded])

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const target = event.target as Element
    if (event.button !== 0 || morph.current.length > 0) return
    if (!target.closest("header") || target.closest("button")) return
    const el = event.currentTarget
    el.setPointerCapture(event.pointerId)
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      rect: el.getBoundingClientRect(),
      hasMoved: false,
    }
  }

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const at = drag.current
    if (!at) return
    const x = event.clientX - at.x
    const y = event.clientY - at.y
    if (!at.hasMoved && Math.hypot(x, y) < DRAG_THRESHOLD) return
    at.hasMoved = true
    const next = keepOnScreen(at.rect, x, y)
    event.currentTarget.style.translate = `${next.x - at.rect.left}px ${next.y - at.rect.top}px`
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const at = drag.current
    drag.current = null
    if (!at?.hasMoved) return
    const { rect } = at
    const next = keepOnScreen(rect, event.clientX - at.x, event.clientY - at.y)
    const isLeft =
      next.x + rect.width / 2 < document.documentElement.clientWidth / 2
    const width = buttonWidth(event.currentTarget)
    const left = isLeft ? next.x : next.x + rect.width - width
    flushSync(() => onMove(next, nearestDock(left, next.y, width)))
    event.currentTarget.style.translate = ""
  }

  return (
    <aside
      ref={box}
      className="panel"
      data-window={id}
      aria-label={label}
      tabIndex={-1}
      style={{ ...windowStyle(id, placement), zIndex: BASE_LEVEL + level }}
      // Taking focus would close whatever the page has open.
      onMouseDown={(event) => {
        if ((event.target as Element).closest("header")) event.preventDefault()
      }}
      onPointerDownCapture={onFront}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={(event) => {
        drag.current = null
        event.currentTarget.style.translate = ""
      }}
      onClick={() => {
        if (!isExpanded) onPress()
      }}
    >
      <div className="panel-body" inert={!isExpanded}>
        {children}
      </div>
      <span className="panel-badge">
        <DockFace icon={icon} text={text} isUnsaved={isUnsaved} />
      </span>
    </aside>
  )
}

function windowStyle(id: string, { dock, point }: Placement): CSSProperties {
  const { width, height } = sizeOf(id)
  const size = {
    "--panel-width": `min(${width}px, 100vw - ${CORNER * 2}px)`,
    height,
  }
  if (!point) {
    return {
      ...size,
      [dock.x < 0.5 ? "left" : "right"]: CORNER,
      [dock.y < 0.5 ? "top" : "bottom"]: CORNER,
      maxHeight: `calc(100% - ${CORNER * 2}px)`,
    }
  }
  // In CSS, so a smaller window pushes it back in by itself.
  const top = `clamp(${EDGE}px, ${point.y}px, max(${EDGE}px, 100% - ${MIN_HEIGHT + EDGE}px))`
  return {
    ...size,
    left: `clamp(${EDGE}px, ${point.x}px, max(${EDGE}px, 100% - var(--panel-width) - ${EDGE}px))`,
    top,
    maxHeight: `calc(100% - ${EDGE}px - ${top})`,
  }
}

function keepOnScreen(rect: DOMRect, x: number, y: number): Point {
  const right = document.documentElement.clientWidth - rect.width - EDGE
  const bottom = window.innerHeight - MIN_HEIGHT - EDGE
  return {
    x: Math.max(EDGE, Math.min(right, rect.left + x)),
    y: Math.max(EDGE, Math.min(bottom, rect.top + y)),
  }
}

/** The window holds the button's face, so its width is known up front. */
const buttonWidth = (el: HTMLElement) =>
  Math.max(
    BUTTON_SIZE,
    el.querySelector<HTMLElement>(".dock-face")?.offsetWidth ?? 0
  )

/** The surface changes size while its contents keep theirs behind the edge. */
function animateMorph(el: HTMLElement, dock: Dock, isExpanded: boolean) {
  const play = (target: Element, closed: Keyframe[], opened: Keyframe) => {
    const frames = [...closed, opened]
    if (isExpanded) return target.animate(frames, MORPH)
    const back = frames
      .reverse()
      .map(({ offset, ...frame }) =>
        typeof offset === "number" ? { ...frame, offset: 1 - offset } : frame
      )
    return target.animate(back, MORPH)
  }

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return [play(el, [{ opacity: 0 }], { opacity: 1 })]
  }

  const { left, top, width, height } = el.getBoundingClientRect()
  const closedWidth = buttonWidth(el)
  const home = homeOf(dock, closedWidth)
  el.style.setProperty("--open-width", `${width}px`)
  el.style.setProperty("--open-height", `${height}px`)
  el.dataset.morphing = ""

  const frame = (x: number, y: number, w: number, h: number, r: number) => ({
    left: `${x}px`,
    top: `${y}px`,
    right: "auto",
    bottom: "auto",
    width: `${w}px`,
    height: `${h}px`,
    maxHeight: "none",
    borderRadius: `${r}px`,
  })
  const [body, badge] = el.children
  return [
    play(
      el,
      [frame(home.left, home.top, closedWidth, BUTTON_SIZE, BUTTON_SIZE / 2)],
      frame(left, top, width, height, 14)
    ),
    play(body, [{ opacity: 0 }, { opacity: 0, offset: 0.2 }], { opacity: 1 }),
    play(badge, [{ opacity: 1 }, { opacity: 0, offset: 0.3 }], { opacity: 0 }),
  ]
}
