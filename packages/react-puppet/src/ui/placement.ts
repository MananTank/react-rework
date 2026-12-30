/** The button's place in the free space, 0 to 1 on each axis. One is always an edge. */
export type Dock = { x: number; y: number }
export type Point = { x: number; y: number }

export const BUTTON_SIZE = 42
const MARGIN = 16
const BUTTON_GAP = 8
/** The gap to the edge for a window that was never moved. */
export const CORNER = 12
/** The least of it, however far a window is dragged or resized. */
export const EDGE = 8

export const TREE = "tree"
/** Holds every open file, each in a tab of its own. */
export const CODE = "code"
export type WindowId = typeof TREE | typeof CODE

/**
 * The tree's window is only as high as its sections, up to `height` or what it
 * was resized to. However low a window is dropped, `minHeight` stays usable.
 */
export const SIZES: Record<
  WindowId,
  { width: number; height: number; minWidth: number; minHeight: number }
> = {
  tree: { width: 340, height: 720, minWidth: 280, minHeight: 360 },
  code: { width: 640, height: 480, minWidth: 320, minHeight: 240 },
}
const KEYS: Record<WindowId, Record<keyof Placement, string>> = {
  tree: {
    dock: "react-puppet:dock",
    point: "react-puppet:panel",
    size: "react-puppet:panel-size",
  },
  code: {
    dock: "react-puppet:code-dock",
    point: "react-puppet:code",
    size: "react-puppet:code-size",
  },
}

/** Null for each side that was never resized. */
export type Size = { width: number | null; height: number | null }
const USUAL_SIZE: Size = { width: null, height: null }

/** Where the button is, and the window once it was dragged away from there. */
export type Placement = { dock: Dock; point: Point | null; size: Size }
export type Placements = Record<WindowId, Placement>

export const dockStyle = ({ x, y }: Dock) => ({
  left: `calc(${MARGIN}px + (100% - ${BUTTON_SIZE + MARGIN * 2}px) * ${x})`,
  top: `calc(${MARGIN}px + (100% - ${BUTTON_SIZE + MARGIN * 2}px) * ${y})`,
})

const freeSpace = () => ({
  width: document.documentElement.clientWidth - BUTTON_SIZE - MARGIN * 2,
  height: window.innerHeight - BUTTON_SIZE - MARGIN * 2,
})

export function homeOf(dock: Dock) {
  const { width, height } = freeSpace()
  return { left: MARGIN + width * dock.x, top: MARGIN + height * dock.y }
}

export function nearestDock(left: number, top: number): Dock {
  const { width, height } = freeSpace()
  const x = clamp((left - MARGIN) / width)
  const y = clamp((top - MARGIN) / height)
  const toSide = Math.min(x, 1 - x) * width
  const toEnd = Math.min(y, 1 - y) * height
  return toSide < toEnd ? { x: Math.round(x), y } : { x, y: Math.round(y) }
}

/** For a window, whose button goes to its closest top corner. */
export function dockNear({
  left,
  top,
  width,
}: Pick<DOMRect, "left" | "top" | "width">) {
  const isLeft = left + width / 2 < document.documentElement.clientWidth / 2
  return nearestDock(isLeft ? left : left + width - BUTTON_SIZE, top)
}

/**
 * What the contents of a window need, which only the tree's window knows. It
 * won't be lower than `least`, and `most` shows all of them. `held` is the
 * highest `least` was, so folding a section doesn't move the title that was
 * just clicked.
 */
export function neededHeight(panel: HTMLElement) {
  const read = (name: string) =>
    Number.parseFloat(panel.style.getPropertyValue(name))
  return {
    least: read("--least") || 0,
    held: read("--held") || 0,
    most: read("--most") || Infinity,
  }
}

const clamp = (ratio: number) => Math.min(1, Math.max(0, ratio))

function readPlacement(id: WindowId): Placement | null {
  const dock = readPoint(KEYS[id].dock)
  return (
    dock && {
      dock: { x: clamp(dock.x), y: clamp(dock.y) },
      point: readPoint(KEYS[id].point),
      size: readSize(KEYS[id].size),
    }
  )
}

export function savePlacement(id: WindowId, { dock, point, size }: Placement) {
  const keys = KEYS[id]
  localStorage.setItem(keys.dock, JSON.stringify(dock))
  localStorage.setItem(keys.size, JSON.stringify(size))
  if (point) localStorage.setItem(keys.point, JSON.stringify(point))
  else localStorage.removeItem(keys.point)
}

export const treePlacement = (): Placement =>
  readPlacement(TREE) ?? { dock: { x: 1, y: 1 }, point: null, size: USUAL_SIZE }

export function codePlacement(tree: Placement): Placement {
  // Across from the tree, so the two don't start on top of each other.
  const across = { x: tree.dock.x < 0.5 ? 1 : 0, y: tree.dock.y }
  const placement = readPlacement(CODE) ?? {
    dock: across,
    point: null,
    size: USUAL_SIZE,
  }
  return { ...placement, dock: freeDock(placement.dock, tree.dock) }
}

/** The closest spot along the same edge that the other button isn't on. */
export function freeDock(dock: Dock, other: Dock): Dock {
  const taken = homeOf(other)
  const isFree = (at: Dock) => {
    const { left, top } = homeOf(at)
    return (
      Math.abs(left - taken.left) > BUTTON_SIZE ||
      Math.abs(top - taken.top) > BUTTON_SIZE
    )
  }

  const space = freeSpace()
  const isOnSide = dock.x === 0 || dock.x === 1
  const step =
    (BUTTON_SIZE + BUTTON_GAP) / (isOnSide ? space.height : space.width)
  for (let i = 0; i * step <= 1; i++) {
    for (const shift of [i * step, -i * step]) {
      const at = isOnSide
        ? { x: dock.x, y: dock.y + shift }
        : { x: dock.x + shift, y: dock.y }
      const isInside = Math.min(at.x, at.y) >= 0 && Math.max(at.x, at.y) <= 1
      if (isInside && isFree(at)) return at
    }
  }
  return dock
}

function readSize(key: string): Size {
  try {
    const { width, height } = JSON.parse(localStorage.getItem(key) ?? "{}")
    return {
      width: Number.isFinite(width) ? width : null,
      height: Number.isFinite(height) ? height : null,
    }
  } catch {
    return USUAL_SIZE
  }
}

function readPoint(key: string): Point | null {
  try {
    const { x, y } = JSON.parse(localStorage.getItem(key) ?? "{}")
    if (Number.isFinite(x) && Number.isFinite(y)) return { x, y }
  } catch {
    // Someone else's value under the same key, so use the default.
  }
  return null
}
