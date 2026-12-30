/** The button's place in the free space, 0 to 1 on each axis. One is always an edge. */
export type Dock = { x: number; y: number }
export type Point = { x: number; y: number }

export const BUTTON_SIZE = 42
const MARGIN = 16
const BUTTON_GAP = 8
/** The gap to the edge for a window that was never moved. */
export const CORNER = 12

export const TREE = "tree"
/** Holds every open file, each in a tab of its own. */
export const CODE = "code"
export type WindowId = typeof TREE | typeof CODE

/**
 * The tree's window is only as high as its sections, up to `height`. However
 * low a window is dropped, `minHeight` of it stays usable.
 */
export const SIZES: Record<
  WindowId,
  { width: number; height: number; minHeight: number }
> = {
  tree: { width: 340, height: 720, minHeight: 360 },
  code: { width: 640, height: 480, minHeight: 240 },
}
const KEYS: Record<WindowId, { dock: string; point: string }> = {
  tree: { dock: "react-puppet:dock", point: "react-puppet:panel" },
  code: { dock: "react-puppet:code-dock", point: "react-puppet:code" },
}

/** Where the button is, and the window once it was dragged away from there. */
export type Placement = { dock: Dock; point: Point | null }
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

const clamp = (ratio: number) => Math.min(1, Math.max(0, ratio))

function readPlacement(id: WindowId): Placement | null {
  const dock = readPoint(KEYS[id].dock)
  return (
    dock && {
      dock: { x: clamp(dock.x), y: clamp(dock.y) },
      point: readPoint(KEYS[id].point),
    }
  )
}

export function savePlacement(id: WindowId, { dock, point }: Placement) {
  const keys = KEYS[id]
  localStorage.setItem(keys.dock, JSON.stringify(dock))
  if (point) localStorage.setItem(keys.point, JSON.stringify(point))
  else localStorage.removeItem(keys.point)
}

export const treePlacement = (): Placement =>
  readPlacement(TREE) ?? { dock: { x: 1, y: 1 }, point: null }

export function codePlacement(tree: Placement): Placement {
  // Across from the tree, so the two don't start on top of each other.
  const across = { x: tree.dock.x < 0.5 ? 1 : 0, y: tree.dock.y }
  const { dock, point } = readPlacement(CODE) ?? { dock: across, point: null }
  return { dock: freeDock(dock, tree.dock), point }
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

function readPoint(key: string): Point | null {
  try {
    const { x, y } = JSON.parse(localStorage.getItem(key) ?? "{}")
    if (Number.isFinite(x) && Number.isFinite(y)) return { x, y }
  } catch {
    // Someone else's value under the same key, so use the default.
  }
  return null
}
