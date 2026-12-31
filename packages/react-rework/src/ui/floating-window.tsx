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
  useState,
} from "react"
import { flushSync } from "react-dom"
import { DockFace } from "./dock-face.tsx"
import type { Icon } from "./icons.tsx"
import {
  BUTTON_SIZE,
  CORNER,
  type Dock,
  dockNear,
  EDGE,
  homeOf,
  neededHeight,
  type Placement,
  type Point,
  SIZES,
  type WindowId,
} from "./placement.ts"
import { ResizeHandles } from "./resize-handles.tsx"

/** Above the picker and its outline. */
const BASE_LEVEL = 3
const DRAG_THRESHOLD = 4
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
  isUnsaved,
  isInFront,
  isExpanded,
  placement,
  hasFocus,
  onMove,
  onResize,
  onCollapsed,
  onFront,
  onPress,
  children,
}: {
  id: WindowId
  label: string
  /** The button's icon, which the window fades into. */
  icon: ComponentProps<typeof Icon>["name"]
  isUnsaved?: boolean
  /** Above the other window. */
  isInFront: boolean
  isExpanded: boolean
  placement: Placement
  hasFocus: boolean
  /** `dock` puts the button near the window's closest top corner. */
  onMove: (point: Point, dock: Dock) => void
  onResize: (placement: Placement) => void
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
  /** While an edge is being dragged. */
  const [resized, setResized] = useState<Placement | null>(null)
  const shown = resized ?? placement
  const minHeightOf = (el: HTMLElement) =>
    Math.max(leastHeight(id, placement), neededHeight(el).least)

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
    const next = keepOnScreen(at.rect, x, y, minHeightOf(event.currentTarget))
    event.currentTarget.style.translate = `${next.x - at.rect.left}px ${next.y - at.rect.top}px`
  }

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const at = drag.current
    drag.current = null
    if (!at?.hasMoved) return
    const { rect } = at
    const next = keepOnScreen(
      rect,
      event.clientX - at.x,
      event.clientY - at.y,
      minHeightOf(event.currentTarget)
    )
    const { width } = rect
    const { least } = neededHeight(event.currentTarget)
    event.currentTarget.style.setProperty("--held", `${least}px`)
    flushSync(() =>
      onMove(next, dockNear({ left: next.x, top: next.y, width }))
    )
    event.currentTarget.style.translate = ""
  }

  return (
    <aside
      ref={box}
      className="panel"
      data-window={id}
      data-sized={shown.size.height !== null || undefined}
      aria-label={label}
      tabIndex={-1}
      style={{
        ...windowStyle(id, shown),
        zIndex: BASE_LEVEL + Number(isInFront),
      }}
      // Taking focus would close whatever the page has open.
      onMouseDown={(event) => {
        const target = event.target as Element
        if (target.closest("header, .resize-handle")) event.preventDefault()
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
        <DockFace icon={icon} isUnsaved={isUnsaved} />
      </span>
      {isExpanded && (
        <ResizeHandles
          id={id}
          placement={placement}
          onResize={setResized}
          onEnd={(next) => {
            onResize(next)
            setResized(null)
          }}
        />
      )}
    </aside>
  )
}

/** One that was made lower than usual can also be dropped lower. */
const leastHeight = (id: WindowId, { size }: Placement) =>
  Math.min(SIZES[id].minHeight, size.height ?? Infinity)

function windowStyle(id: WindowId, placement: Placement): CSSProperties {
  const { dock, point, size: own } = placement
  const width = own.width ?? SIZES[id].width
  const height = own.height ?? SIZES[id].height
  const minHeight = leastHeight(id, placement)
  const top = `clamp(${EDGE}px, ${point?.y ?? 0}px, max(${EDGE}px, 100dvh - ${EDGE}px - max(${minHeight}px, var(--held, 0px))))`
  const size = {
    "--panel-width": `min(${width}px, 100vw - ${CORNER * 2}px)`,
    "--panel-size": `${height}px`,
    "--panel-limit": point
      ? `calc(100dvh - ${EDGE}px - ${top})`
      : `calc(100dvh - ${CORNER * 2}px)`,
  }
  if (!point) {
    return {
      ...size,
      [dock.x < 0.5 ? "left" : "right"]: CORNER,
      // Held by its top at the bottom too, so folding a section doesn't move
      // the title that was just clicked.
      top:
        dock.y < 0.5
          ? CORNER
          : `max(${CORNER}px, 100dvh - ${CORNER}px - var(--panel-held))`,
    }
  }
  // In CSS, so a smaller window pushes it back in by itself.
  return {
    ...size,
    left: `clamp(${EDGE}px, ${point.x}px, max(${EDGE}px, 100% - var(--panel-width) - ${EDGE}px))`,
    top,
  }
}

function keepOnScreen(
  rect: DOMRect,
  x: number,
  y: number,
  minHeight: number
): Point {
  const right = document.documentElement.clientWidth - rect.width - EDGE
  const bottom = window.innerHeight - minHeight - EDGE
  return {
    x: Math.max(EDGE, Math.min(right, rect.left + x)),
    y: Math.max(EDGE, Math.min(bottom, rect.top + y)),
  }
}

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
  const home = homeOf(dock)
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
      [frame(home.left, home.top, BUTTON_SIZE, BUTTON_SIZE, BUTTON_SIZE / 2)],
      frame(left, top, width, height, 14)
    ),
    play(body, [{ opacity: 0 }, { opacity: 0, offset: 0.2 }], { opacity: 1 }),
    play(badge, [{ opacity: 1 }, { opacity: 0, offset: 0.3 }], { opacity: 0 }),
  ]
}
