import { useEffect, useEffectEvent, useRef, useState } from "react"
import { spacingEdits } from "../../engine/spacing/edits.ts"
import {
  contains,
  inspect,
  measure,
  type Reading,
  type Space,
} from "../../engine/spacing/geometry.ts"
import { createOriginLookup } from "../../engine/spacing/origin.ts"
import { editSpacing, pinSpace, resetSpacing } from "../../store.ts"
import type { Point } from "../placement.ts"

// Multiple gutters can share one CSS property. Only toggle the active strip.
function sameSpace(a: Reading, b: Reading) {
  const first = a.space.sources[0]
  const second = b.space.sources[0]
  return (
    first.element === second.element &&
    first.property === second.property &&
    a.rect !== null &&
    b.rect !== null &&
    a.rect.x === b.rect.x &&
    a.rect.y === b.rect.y &&
    a.rect.width === b.rect.width &&
    a.rect.height === b.rect.height
  )
}

export function useInspection(host: Element | null, pinned: Reading | null) {
  const [lookup] = useState(createOriginLookup)
  const [preview, setPreview] = useState<Reading | null>(null)
  const dismissed = useRef<DOMRect | null>(null)
  const selected = pinned?.space
  const reading = pinned ?? preview

  const togglePin = useEffectEvent((space: Space | null) => {
    const next = space && { ...measure(space), animate: true }
    const unpin = pinned && next && sameSpace(pinned, next)
    dismissed.current = unpin ? pinned.rect : null
    setPreview(null)
    pinSpace(unpin ? null : next)
  })

  useEffect(() => {
    if (!host) return
    let point: Point | null = null
    let touch: Point | null = null
    let frame = 0
    let hideTimer = 0
    let last: Reading | null = null
    let resized = false
    let moving = false
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")

    function cancelHide() {
      window.clearTimeout(hideTimer)
      hideTimer = 0
    }

    function withOrigins(space: Space) {
      return {
        ...space,
        sources: space.sources.map((source) =>
          spacingEdits.resolve(source, lookup)
        ),
      }
    }

    function hit({ x, y }: Point) {
      let element = document.elementFromPoint(x, y)
      if (element === host) return null
      // SVG paths can be the pointer target inside an icon button.
      while (element && !(element instanceof HTMLElement))
        element = element.parentElement
      if (!element) return null
      let space = inspect(element, { x, y })
      if (!space) {
        const button = element.closest<HTMLElement>("button, [role=button]")
        if (button && button !== element) space = inspect(button, { x, y })
      }
      return space && withOrigins(space)
    }

    function update() {
      frame = 0
      dismissed.current = null
      if (selected) {
        if (!selected.sources.every(({ element }) => element.isConnected)) {
          pinSpace(null)
          return
        }
        pinSpace(measure(resized ? withOrigins(selected) : selected))
        return
      }
      const space = point && hit(point)
      const animate = moving && !reduced.matches
      moving = false
      // Only defer hiding when crossing a blank stretch. A new target
      // takes over on the very next animation frame.
      if (!space && animate && (last || hideTimer)) {
        last = null
        if (!hideTimer) {
          hideTimer = window.setTimeout(() => {
            hideTimer = 0
            setPreview(null)
          }, 75)
        }
        return
      }
      cancelHide()
      last = space ? { ...measure(space), animate } : null
      setPreview(last)
    }

    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }

    function move(event: PointerEvent) {
      if (
        selected ||
        event.buttons ||
        event.pointerType === "touch" ||
        event.target === host
      )
        return
      const position = { x: event.clientX, y: event.clientY }
      // A small movement after unpinning shouldn't bring it right back.
      if (dismissed.current && contains(dismissed.current, position)) return
      dismissed.current = null
      point = position
      if (!last?.rect || !contains(last.rect, point)) {
        moving = true
        schedule()
      }
    }

    function leave() {
      if (selected) return
      cancelHide()
      dismissed.current = null
      point = null
      last = null
      setPreview(null)
    }

    function down(event: PointerEvent) {
      if (event.target === host || event.button !== 0) return
      const position = { x: event.clientX, y: event.clientY }
      // A tap in a small gap can be redirected to a nearby button.
      touch = event.pointerType === "touch" ? position : null
      // A press to inspect shouldn't dismiss an open menu or focus a field.
      if (hit(position)) {
        event.stopImmediatePropagation()
        if (!touch) event.preventDefault()
      }
    }

    function click(event: MouseEvent) {
      if (event.target === host || !event.detail || event.defaultPrevented)
        return
      const space = hit(touch ?? { x: event.clientX, y: event.clientY })
      touch = null
      if (space) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
      cancelAnimationFrame(frame)
      cancelHide()
      frame = 0
      point = null
      last = null
      togglePin(space)
    }

    function resize() {
      resized = true
      schedule()
    }

    const observer = new ResizeObserver(schedule)
    if (selected) {
      for (const { element } of selected.sources) {
        observer.observe(element)
        if (element.parentElement) observer.observe(element.parentElement)
      }
    }
    window.addEventListener("pointerdown", down, true)
    window.addEventListener("click", click, true)
    window.addEventListener("pointermove", move, true)
    document.addEventListener("pointerleave", leave)
    window.addEventListener("scroll", schedule, true)
    window.addEventListener("resize", resize)
    return () => {
      cancelAnimationFrame(frame)
      cancelHide()
      observer.disconnect()
      window.removeEventListener("pointerdown", down, true)
      window.removeEventListener("click", click, true)
      window.removeEventListener("pointermove", move, true)
      document.removeEventListener("pointerleave", leave)
      window.removeEventListener("scroll", schedule, true)
      window.removeEventListener("resize", resize)
    }
  }, [host, selected, lookup])

  function change(index: number, value: number | null) {
    if (!reading) return
    editSpacing(reading.space.sources[index], value)
    setPreview(null)
    pinSpace(measure(reading.space))
  }

  function reset() {
    setPreview(null)
    resetSpacing()
  }

  return { reading, change, reset }
}
