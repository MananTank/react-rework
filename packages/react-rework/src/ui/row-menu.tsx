import { type KeyboardEvent, useEffect, useRef, useState } from "react"
import { canRemove, countOf, setCount } from "../engine/structure.ts"
import { locate, type TreeNode } from "../engine/tree.ts"
import { openFile, removeNode, viewFile } from "../store.ts"
import { itemForKey, place } from "./controls/popup.ts"
import { Icon } from "./icons.tsx"

const WIDTH = 124

export function RowMenu({
  node,
  anchor,
  onClose,
}: {
  node: TreeNode
  anchor: DOMRect
  /** `hasFocus` is false when the focus already went somewhere else. */
  onClose: (hasFocus: boolean) => void
}) {
  const menu = useRef<HTMLDivElement>(null)
  const [location, setLocation] = useState(node.location)
  const count = countOf(node)

  useEffect(() => {
    let isCurrent = true
    void locate(node).then(() => {
      if (isCurrent) setLocation(node.location)
    })
    return () => {
      isCurrent = false
    }
  }, [node])

  useEffect(() => {
    const popup = menu.current
    if (!popup) return
    // The top layer is the only place the scrolling panel can't clip it.
    popup.showPopover()
    place(popup, anchor, WIDTH)
    popup.focus({ preventScroll: true })
  }, [anchor])

  useEffect(() => {
    const root = menu.current?.getRootNode()
    const onMove = (event: Event) => {
      if (event.target !== menu.current) onClose(true)
    }
    root?.addEventListener("scroll", onMove, { capture: true, passive: true })
    window.addEventListener("resize", onMove)
    return () => {
      root?.removeEventListener("scroll", onMove, { capture: true })
      window.removeEventListener("resize", onMove)
    }
  }, [onClose])

  const run = (action: () => void) => () => {
    onClose(true)
    action()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault()
      onClose(true)
      return
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault()
      if (canRemove(node)) run(() => removeNode(node))()
      return
    }
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(
        "button:not(:disabled)"
      ),
    ]
    const from = event.target as HTMLElement
    const next =
      event.key === "ArrowUp" && !items.includes(from)
        ? items.at(-1)
        : itemForKey(event.key, items, from)
    if (!next) return
    event.preventDefault()
    next.focus()
  }

  return (
    <div
      ref={menu}
      popover="manual"
      className="select-menu row-menu"
      role="menu"
      aria-label={`Actions for ${node.name}`}
      tabIndex={-1}
      data-takes-escape
      onKeyDown={onKeyDown}
      // Keeps the focus in the menu, so this press doesn't close it first.
      onMouseDown={(event) => event.preventDefault()}
      onContextMenu={(event) => event.preventDefault()}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) onClose(false)
      }}
    >
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        disabled={!location}
        title={location ? undefined : "No source found"}
        onClick={run(() => {
          if (location) viewFile(location)
        })}
      >
        <Icon name="file" />
        View file
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        disabled={!location}
        title={location ? undefined : "No source found"}
        onClick={run(() => {
          if (location) openFile(location)
        })}
      >
        <Icon name="editor" />
        Open in editor
      </button>
      {count !== null && (
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          onClick={run(() => setCount(node, count + 1))}
        >
          <Icon name="duplicate" />
          Duplicate
        </button>
      )}
      {canRemove(node) && (
        <button
          type="button"
          role="menuitem"
          tabIndex={-1}
          data-danger
          onClick={run(() => removeNode(node))}
        >
          <Icon name="trash" />
          Delete
        </button>
      )}
    </div>
  )
}
