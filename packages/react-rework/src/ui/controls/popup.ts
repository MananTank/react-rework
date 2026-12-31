// Adapted from DialKit, MIT © 2026 Josh Puckett. See LICENSE-dialkit.

const GAP = 4
const EDGE = 8
const MAX_HEIGHT = 320

/**
 * Below the trigger, or above it when there's more room there. As wide as the
 * trigger, unless given a width, which then lines up with its right edge.
 */
export function place(popup: HTMLElement, trigger: DOMRect, ownWidth?: number) {
  const { top, bottom } = trigger
  const width = ownWidth ?? trigger.width
  const left = Math.max(EDGE, trigger.right - width)
  const height = Math.min(popup.scrollHeight + 2, MAX_HEIGHT)
  const below = window.innerHeight - bottom - GAP - EDGE
  const above = top - GAP - EDGE
  const isAbove = below < height && above > below
  const room = Math.max(0, Math.min(MAX_HEIGHT, isAbove ? above : below))

  popup.dataset.side = isAbove ? "above" : "below"
  popup.style.left = `${left}px`
  popup.style.width = `${width}px`
  popup.style.maxHeight = `${room}px`
  popup.style.top = isAbove
    ? `${top - GAP - Math.min(height, room)}px`
    : `${bottom + GAP}px`
}

/** Where a key moves to in a menu. */
export function itemForKey(
  key: string,
  items: HTMLElement[],
  from: HTMLElement
) {
  const index = items.indexOf(from)
  if (key === "Home") return items[0]
  if (key === "End") return items.at(-1)
  if (key === "ArrowDown") return items[index + 1]
  if (key === "ArrowUp") return items[index - 1]
  if (key.length !== 1 || key === " ") return undefined
  // Typing a letter goes to the next option that starts with it.
  return [...items.slice(index + 1), ...items.slice(0, index + 1)].find(
    (item) => item.textContent?.toLowerCase().startsWith(key.toLowerCase())
  )
}
