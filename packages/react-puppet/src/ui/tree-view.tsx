import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { canRemove } from "../engine/structure.ts"
import type { TreeNode } from "../engine/tree.ts"
import {
  followPointer,
  hover,
  removeNode,
  selectInTree,
  toggle,
  usePuppet,
} from "../store.ts"
import { Icon } from "./icons.tsx"
import { RowMenu } from "./row-menu.tsx"

const INDENT = 10
const MAX_INDENT = 14

type Row = { node: TreeNode; depth: number }

export function TreeView() {
  const { tree, selected, expanded, spacing } = usePuppet()
  const list = useRef<HTMLDivElement>(null)

  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect } | null>(null)
  // Read again on every render, since the menu can outlive its component.
  const menuNode = menu && tree?.byId.get(menu.id)

  const openMenu = (id: string, button: Element) => {
    setMenu({ id, anchor: button.getBoundingClientRect() })
  }

  const onContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    // The keyboard's menu key lands on the tree, so that means the selection.
    const row =
      (event.target as Element).closest(".row") ??
      event.currentTarget.querySelector("[aria-selected=true]")
    const button = row?.querySelector(".row-more")
    if (row && button) openMenu(row.id, button)
  }

  const rows = useMemo(() => {
    const visible: Row[] = []
    const add = (nodes: TreeNode[], depth: number) => {
      for (const node of nodes) {
        visible.push({ node, depth })
        if (expanded.has(node.id)) add(node.children, depth + 1)
      }
    }
    add(tree?.nodes ?? [], 0)
    return visible
  }, [tree, expanded])

  const selectedId = selected?.id
  const showNeighbors = !!spacing
  useEffect(() => {
    const viewport = list.current?.parentElement
    const row = list.current?.querySelector("[aria-selected=true]")
    if (!viewport || !row) return
    if (!showNeighbors) {
      row.scrollIntoView({ block: "nearest" })
      return
    }
    // The lower panel can change how many rows fit as the window moves.
    const observer = new ResizeObserver(() =>
      row.scrollIntoView({ block: "center" })
    )
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [selectedId, showNeighbors])

  const onKeyDown = (event: KeyboardEvent) => {
    const index = rows.findIndex(({ node }) => node.id === selectedId)
    const node = rows[index]?.node
    if (!node) {
      if (!/^(?:Arrow|Home|End)/.test(event.key) || !rows[0]) return
      event.preventDefault()
      void selectInTree(rows[0].node)
      return
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault()
      if (canRemove(node)) removeNode(node)
      return
    }
    const isExpanded = expanded.has(node.id) && node.children.length > 0

    const target = {
      ArrowDown: rows[index + 1]?.node,
      ArrowUp: rows[index - 1]?.node,
      Home: rows[0]?.node,
      End: rows.at(-1)?.node,
      ArrowRight: isExpanded ? node.children[0] : undefined,
      ArrowLeft: isExpanded ? undefined : (node.parent ?? undefined),
    }[event.key]

    if (target) void selectInTree(target)
    else if (event.key === "ArrowRight") toggle(node, true)
    else if (event.key === "ArrowLeft") toggle(node, false)
    else return
    event.preventDefault()
  }

  return (
    <>
      <div
        ref={list}
        className="tree"
        role="tree"
        aria-label="Components"
        tabIndex={0}
        aria-activedescendant={selectedId}
        onKeyDown={onKeyDown}
        onContextMenu={onContextMenu}
        onPointerLeave={() => hover([])}
      >
        {rows.map(({ node, depth }) => (
          <TreeRow
            key={node.id}
            node={node}
            depth={depth}
            isSelected={node.id === selectedId}
            isExpanded={expanded.has(node.id)}
            isMenuOpen={node.id === menu?.id}
            onMenu={(button) =>
              node.id === menu?.id ? setMenu(null) : openMenu(node.id, button)
            }
          />
        ))}
      </div>
      {menu && menuNode && (
        <RowMenu
          key={menu.id}
          node={menuNode}
          anchor={menu.anchor}
          onClose={(hasFocus) => {
            setMenu(null)
            if (hasFocus) list.current?.focus({ preventScroll: true })
          }}
        />
      )}
    </>
  )
}

function TreeRow({
  node,
  depth,
  isSelected,
  isExpanded,
  isMenuOpen,
  onMenu,
}: Row & {
  isSelected: boolean
  isExpanded: boolean
  isMenuOpen: boolean
  onMenu: (button: Element) => void
}) {
  const hasChildren = node.children.length > 0
  return (
    <div
      id={node.id}
      className="row"
      role="treeitem"
      aria-level={depth + 1}
      aria-selected={isSelected}
      aria-expanded={hasChildren ? isExpanded : undefined}
      data-menu-open={isMenuOpen || undefined}
      style={{ paddingInlineStart: 6 + Math.min(depth, MAX_INDENT) * INDENT }}
      // Not onPointerEnter, which React skips when it comes from the page.
      onPointerOver={() => hover([node])}
      onPointerMove={followPointer}
      onClick={() => void selectInTree(node)}
      onDoubleClick={() => toggle(node, !isExpanded)}
    >
      <span
        className="chevron"
        data-empty={!hasChildren || undefined}
        onClick={(event) => {
          event.stopPropagation()
          toggle(node, !isExpanded)
        }}
      >
        {hasChildren && <Icon name="chevron" />}
      </span>
      <span className="row-name" data-kind={node.kind}>
        {node.name}
      </span>
      {node.itemKey && <span className="row-note">{node.itemKey}</span>}
      {node.text && <span className="row-note">{node.text}</span>}
      {node.kind === "server" && <span className="row-note">server</span>}
      <button
        type="button"
        className="row-more"
        // The keyboard opens it with the menu key or Shift+F10 instead.
        tabIndex={-1}
        aria-label={`Actions for ${node.name}`}
        aria-haspopup="menu"
        // The focus stays where it is, so this press can also close the menu.
        onMouseDown={(event) => event.preventDefault()}
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation()
          onMenu(event.currentTarget)
        }}
      >
        <Icon name="more" />
      </button>
    </div>
  )
}
