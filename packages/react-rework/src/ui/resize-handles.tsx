import { type PointerEvent, useRef } from "react"
import {
  CORNER,
  dockNear,
  EDGE,
  neededHeight,
  type Placement,
  SIZES,
  type WindowId,
} from "./placement.ts"

/** Compass points, with the corners last so they lie on top of the edges. */
const HANDLES = ["n", "s", "w", "e", "nw", "ne", "sw", "se"] as const
type Handle = (typeof HANDLES)[number]

type Drag = {
  x: number
  y: number
  rect: DOMRect
  needed: Needed
  next: Placement | null
}
type Needed = ReturnType<typeof neededHeight>

/** Every edge and corner of a window. A double click undoes its resizing. */
export function ResizeHandles({
  id,
  placement,
  onResize,
  onEnd,
}: {
  id: WindowId
  placement: Placement
  /** Called with null when it's back to what it was. */
  onResize: (next: Placement | null) => void
  onEnd: (next: Placement) => void
}) {
  const drag = useRef<Drag | null>(null)

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const el = event.currentTarget
    const panel = el.closest<HTMLElement>(".panel")
    if (event.button !== 0 || !panel || "morphing" in panel.dataset) return
    el.setPointerCapture(event.pointerId)
    const rect = panel.getBoundingClientRect()
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      rect,
      needed: neededHeight(panel),
      next: null,
    }
  }

  const onPointerMove = (event: PointerEvent, handle: Handle) => {
    const at = drag.current
    if (!at) return
    const x = event.clientX - at.x
    const y = event.clientY - at.y
    if (!at.next && x === 0 && y === 0) return
    at.next = resized(id, placement, at, handle, x, y)
    onResize(at.next)
  }

  const reset = (el: HTMLElement, handle: Handle) => {
    const rect = el.closest(".panel")?.getBoundingClientRect()
    if (!rect) return
    const { dock, point, size } = placement
    const isWide = handle !== "n" && handle !== "s"
    const isHigh = handle !== "w" && handle !== "e"
    // On the right side of the page, its right edge is the one that stays.
    const left =
      isWide && dock.x >= 0.5 ? rect.right - SIZES[id].width : rect.left
    onEnd({
      dock,
      point: point && { x: left, y: rect.top },
      size: {
        width: isWide ? null : size.width,
        height: isHigh ? null : size.height,
      },
    })
  }

  return HANDLES.map((handle) => (
    <div
      key={handle}
      className="resize-handle"
      data-handle={handle}
      onPointerDown={onPointerDown}
      onPointerMove={(event) => onPointerMove(event, handle)}
      onPointerUp={() => {
        const next = drag.current?.next
        drag.current = null
        if (next) onEnd(next)
      }}
      onPointerCancel={() => {
        drag.current = null
        onResize(null)
      }}
      onDoubleClick={(event) => reset(event.currentTarget, handle)}
    />
  ))
}

function resized(
  id: WindowId,
  { dock, point, size }: Placement,
  { rect, needed }: Drag,
  handle: Handle,
  x: number,
  y: number
): Placement {
  const page = {
    width: document.documentElement.clientWidth,
    height: window.innerHeight,
  }
  const { minWidth, minHeight, height: usualHeight } = SIZES[id]
  // Folded sections can make it lower than that already, so it won't jump.
  const least = {
    width: Math.min(minWidth, rect.width),
    height: Math.min(Math.max(minHeight, needed.least), rect.height),
  }
  // Any higher, there would be nothing to show.
  const most = Math.max(needed.most, rect.height)
  let { left, top, right, bottom } = rect
  if (handle.includes("w")) {
    left = between(EDGE, left + x, right - least.width)
  }
  if (handle.includes("e")) {
    right = between(left + least.width, right + x, page.width - EDGE)
  }
  if (handle.includes("n")) {
    top = between(Math.max(EDGE, bottom - most), top + y, bottom - least.height)
  }
  if (handle.includes("s")) {
    bottom = between(
      top + least.height,
      bottom + y,
      Math.min(page.height - EDGE, top + most)
    )
  }

  const isWide = handle !== "n" && handle !== "s"
  const isHigh = handle !== "w" && handle !== "e"
  const height = bottom - top
  const isLimit = isHigh && height < most
  // Showing everything sets no limit for when there's more to show.
  const usual = [size.height, null].find((at) => (at ?? usualHeight) >= height)
  const next = {
    width: isWide ? right - left : size.width,
    height: !isHigh
      ? size.height
      : isLimit || usual === undefined
        ? height
        : usual,
  }
  // It holds on to its corner of the page, as long as that's where it still is.
  const isInCorner =
    !point &&
    isNear(dock.x < 0.5 ? left : page.width - right, CORNER) &&
    isNear(
      top,
      dock.y < 0.5
        ? CORNER
        : Math.max(
            CORNER,
            page.height -
              CORNER -
              Math.max(next.height ?? usualHeight, needed.held)
          )
    )
  if (isInCorner) return { dock, point: null, size: next }
  return {
    dock: dockNear({ left, top, width: right - left }),
    point: { x: left, y: top },
    size: next,
  }
}

const between = (least: number, value: number, most: number) =>
  Math.max(least, Math.min(most, value))

const isNear = (a: number, b: number) => Math.abs(a - b) < 1
