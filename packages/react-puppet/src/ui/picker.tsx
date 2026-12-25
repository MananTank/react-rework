import { useEffect, useRef } from "react"
import { hostNodes, type TreeNode } from "../engine/tree.ts"
import { hoverElement, pickElement, usePuppet } from "../store.ts"

/** Covers the page while picking, so clicks choose instead of clicking. */
export function Picker({ host }: { host: Element }) {
  const { isPicking, hovered, tree } = usePuppet()

  const elementAt = (event: React.PointerEvent | React.MouseEvent) =>
    document
      .elementsFromPoint(event.clientX, event.clientY)
      .find((element) => element !== host) ?? null

  return (
    <>
      {isPicking && (
        <div
          className="picker"
          data-loading={!tree || undefined}
          // Taking focus would close whatever the page has open.
          onMouseDown={(event) => event.preventDefault()}
          onPointerMove={(event) => void hoverElement(elementAt(event))}
          onPointerLeave={() => void hoverElement(null)}
          onClick={(event) => {
            const element = elementAt(event)
            if (element) void pickElement(element)
          }}
        />
      )}
      {hovered.length > 0 && <Highlights nodes={hovered} />}
    </>
  )
}

function Highlights({ nodes }: { nodes: TreeNode[] }) {
  const boxes = useRef<HTMLDivElement>(null)

  // The page can scroll or animate underneath, so follow it every frame.
  useEffect(() => {
    let frame = 0
    const follow = () => {
      frame = requestAnimationFrame(follow)
      if (!boxes.current) return
      // Measured before any box moves, so the page is laid out only once.
      const rects = nodes.map(boundsOf)
      // They'd all say the same, so only the first one in view has a label.
      const labeled = Math.max(0, rects.findIndex(isInView))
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
    <div ref={boxes}>
      {nodes.map(({ id, name, location }) => (
        <div key={id} className="highlight" hidden>
          <span className="highlight-label">
            {name}
            {location && (
              <span className="highlight-file">
                {location.file.split("/").at(-1)}:{location.line}
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  )
}

const isInView = (rect: ReturnType<typeof boundsOf>) =>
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
