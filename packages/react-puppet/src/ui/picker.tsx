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
      {hovered && <Highlight node={hovered} />}
    </>
  )
}

function Highlight({ node }: { node: TreeNode }) {
  const box = useRef<HTMLDivElement>(null)

  // The page can scroll or animate underneath, so follow it every frame.
  useEffect(() => {
    let frame = 0
    const follow = () => {
      frame = requestAnimationFrame(follow)
      const el = box.current
      if (!el) return
      const rect = boundsOf(node)
      el.hidden = !rect
      if (!rect) return
      el.style.translate = `${rect.left}px ${rect.top}px`
      el.style.width = `${rect.width}px`
      el.style.height = `${rect.height}px`
      el.style.borderRadius = rect.radius
      el.dataset.label = rect.top < 28 ? "inside" : "above"
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [node])

  const { location } = node
  return (
    <div ref={box} className="highlight" hidden>
      <span className="highlight-label">
        {node.name}
        {location && (
          <span className="highlight-file">
            {location.file.split("/").at(-1)}:{location.line}
          </span>
        )}
      </span>
    </div>
  )
}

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
