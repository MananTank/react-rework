import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react"
import {
  contains,
  inspect,
  measure,
  type Reading,
} from "../engine/spacing/geometry.ts"
import { withInstances } from "../engine/spacing/instances.ts"
import { hostNodes, type TreeNode } from "../engine/tree.ts"
import {
  dismissSpacing,
  hoverElement,
  pickElement,
  useRework,
} from "../store.ts"
import { edgesOf, Guides } from "./guides.tsx"
import type { Point } from "./placement.ts"
import { SpacingHighlight } from "./spacing/highlight.tsx"
import { useInspection } from "./spacing/use-inspection.ts"

export function Picker({ host }: { host: Element }) {
  const { isPicking, hovered, spacing, settings } = useRework()
  useInspection(spacing?.space)
  if (isPicking) return <PickingLayer host={host} />
  if (hovered.length) return <Highlights nodes={hovered} />
  if (spacing && !settings)
    return <SpacingHighlight reading={spacing} onDismiss={dismissSpacing} />
  return null
}

function hit(host: Element, point: Point) {
  const element = document
    .elementsFromPoint(point.x, point.y)
    .find((element) => element !== host)
  const space = element instanceof HTMLElement ? inspect(element, point) : null
  const reading = space && measure(space)
  return {
    element: element ?? null,
    reading: reading?.rect && contains(reading.rect, point) ? reading : null,
  }
}

/** One layer intercepts both kinds of picks so the page never hears a click. */
function PickingLayer({ host }: { host: Element }) {
  const { hovered, tree } = useRework()
  const [preview, setPreview] = useState<Reading | null>(null)
  const touch = useRef<Point | null>(null)
  const pointer = useRef<Point | null>(null)
  const frame = useRef(0)

  const schedule = useCallback(() => {
    if (frame.current || !pointer.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      if (!pointer.current) return
      const { element, reading } = hit(host, pointer.current)
      setPreview(reading)
      void hoverElement(reading ? null : element)
      if (reading && tree) {
        void withInstances(tree, reading.space).then((space) => {
          if (!space.sources.some((source) => source.instances)) return
          const next = measure(space)
          setPreview((current) =>
            current?.space === reading.space ? next : current
          )
        })
      }
    })
  }, [host, tree])

  useEffect(() => {
    schedule()
    window.addEventListener("scroll", schedule, true)
    window.addEventListener("resize", schedule)
    return () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      window.removeEventListener("scroll", schedule, true)
      window.removeEventListener("resize", schedule)
    }
  }, [schedule])

  return (
    <>
      <div
        className="picker"
        data-loading={!tree || undefined}
        // Taking focus would close whatever the page has open.
        onMouseDown={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          // A tap in a narrow gutter can be redirected to a nearby button.
          touch.current =
            event.pointerType === "touch"
              ? { x: event.clientX, y: event.clientY }
              : null
        }}
        onPointerMove={(event) => {
          if (event.pointerType === "touch") return
          pointer.current = { x: event.clientX, y: event.clientY }
          schedule()
        }}
        onPointerLeave={() => {
          pointer.current = null
          setPreview(null)
          void hoverElement(null)
        }}
        onClick={(event) => {
          const point = touch.current ?? { x: event.clientX, y: event.clientY }
          const { element, reading } = hit(host, point)
          if (element) void pickElement(element, reading?.space ?? null)
        }}
      />
      {preview ? (
        <SpacingHighlight reading={preview} />
      ) : (
        hovered.length > 0 && <Highlights nodes={hovered} />
      )}
    </>
  )
}

function Highlights({ nodes }: { nodes: TreeNode[] }) {
  const boxes = useRef<HTMLDivElement>(null)
  const guides = useRef<HTMLDivElement>(null)

  // The page can scroll or animate underneath, so follow it every frame.
  useLayoutEffect(() => {
    let frame = 0
    const follow = () => {
      frame = requestAnimationFrame(follow)
      if (!boxes.current || !guides.current) return
      // Measured before any box moves, so the page is laid out only once.
      const rects = nodes.map(boundsOf)
      // They'd all say the same, so only the first one in view has a label.
      const labeled = Math.max(0, rects.findIndex(isInView))
      placeGuides(guides.current, rects[labeled])
      for (const [i, rect] of rects.entries()) {
        const el = boxes.current.children[i] as HTMLElement
        el.hidden = !rect
        if (!rect) continue
        el.style.translate = `${rect.left}px ${rect.top}px`
        el.style.width = `${rect.width}px`
        el.style.height = `${rect.height}px`
        el.style.borderRadius = rect.radius
        if (i !== labeled) delete el.dataset.label
        else el.dataset.label = rect.top < 28 ? "inside" : "above"
      }
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [nodes])

  return (
    <>
      <Guides ref={guides} />
      <div ref={boxes}>
        {nodes.map(({ id, name, location }) => (
          <div key={id} className="highlight" hidden>
            <span className="highlight-label">
              {name}
              {location && (
                <span>
                  {location.file.split("/").at(-1)}:{location.line}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </>
  )
}

type Bounds = ReturnType<typeof boundsOf>

/** Only around the one with the label, since more would cover the page. */
function placeGuides(el: HTMLElement, rect: Bounds) {
  el.hidden = !rect
  if (!rect) return
  for (const [name, value] of Object.entries(edgesOf(rect))) {
    el.style.setProperty(name, value)
  }
}

const isInView = (rect: Bounds) =>
  rect !== null &&
  rect.top < window.innerHeight &&
  rect.top + rect.height > 0 &&
  rect.left < window.innerWidth &&
  rect.left + rect.width > 0

function boundsOf(node: TreeNode) {
  const hosts = hostNodes(node)
  let left = Infinity
  let top = Infinity
  let right = -Infinity
  let bottom = -Infinity
  for (const host of hosts) {
    const rect = rectOf(host)
    if (rect.width === 0 && rect.height === 0) continue
    left = Math.min(left, rect.left)
    top = Math.min(top, rect.top)
    right = Math.max(right, rect.right)
    bottom = Math.max(bottom, rect.bottom)
  }
  if (left === Infinity) return null
  const [only] = hosts
  return {
    left,
    top,
    width: right - left,
    height: bottom - top,
    radius:
      hosts.length === 1 && only instanceof Element
        ? getComputedStyle(only).borderRadius
        : "0px",
  }
}

function rectOf(host: Element | Text) {
  if (host instanceof Element) return host.getBoundingClientRect()
  const range = document.createRange()
  range.selectNodeContents(host)
  return range.getBoundingClientRect()
}
