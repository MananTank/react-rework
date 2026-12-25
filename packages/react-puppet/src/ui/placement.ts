/** The button's place in the free space, 0 to 1 on each axis. One is always an edge. */
export type Dock = { x: number; y: number }
export type Point = { x: number; y: number }

/** The height of every button, and the width of one without a name. */
export const BUTTON_SIZE = 42
const MARGIN = 16

/** A file's button is as wide as its name, up to this. */
export const MAX_BUTTON_WIDTH = 180
const BUTTON_GAP = 8
/** How far a window sits from the one it opens over, to keep both headers. */
const CASCADE = 28
/** The gap to the edge for a window that was never moved. */
export const CORNER = 12

export const TREE = "tree"
/** A window is the tree, or it's named after the file it shows. */
const kindOf = (id: string) => (id === TREE ? "tree" : "code")

/** Fixed, or the tabs would move under the pointer when their content does. */
const SIZES = {
  tree: { width: 340, height: 480 },
  code: { width: 640, height: 480 },
}
const KEYS = {
  tree: { dock: "react-puppet:dock", point: "react-puppet:panel" },
  code: { dock: "react-puppet:code-dock", point: "react-puppet:code" },
}

/** Where the button is, and the window once it was dragged away from there. */
export type Placement = { dock: Dock; point: Point | null }
export type Placements = Record<string, Placement>

export const sizeOf = (id: string) => SIZES[kindOf(id)]

/** The shift stands in for the width, which only CSS knows before it shows. */
export const dockStyle = ({ x, y }: Dock) => ({
  left: `calc(${MARGIN}px + (100% - ${MARGIN * 2}px) * ${x})`,
  top: `calc(${MARGIN}px + (100% - ${BUTTON_SIZE + MARGIN * 2}px) * ${y})`,
  transform: `translateX(${x * -100}%)`,
  // Its middle after the shift, so a press doesn't scale it sideways.
  transformOrigin: `${50 - x * 100}% 50%`,
})

const freeSpace = (buttonWidth: number) => ({
  width: screenWidth() - buttonWidth - MARGIN * 2,
  height: window.innerHeight - BUTTON_SIZE - MARGIN * 2,
})

export function homeOf(dock: Dock, buttonWidth: number) {
  const { width, height } = freeSpace(buttonWidth)
  return { left: MARGIN + width * dock.x, top: MARGIN + height * dock.y }
}

export function nearestDock(
  left: number,
  top: number,
  buttonWidth: number
): Dock {
  const { width, height } = freeSpace(buttonWidth)
  const x = clamp((left - MARGIN) / width)
  const y = clamp((top - MARGIN) / height)
  const toSide = Math.min(x, 1 - x) * width
  const toEnd = Math.min(y, 1 - y) * height
  return toSide < toEnd ? { x: Math.round(x), y } : { x, y: Math.round(y) }
}

const clamp = (ratio: number) => Math.min(1, Math.max(0, ratio))

function readPlacement(kind: keyof typeof KEYS): Placement | null {
  const dock = readPoint(KEYS[kind].dock)
  return (
    dock && {
      dock: { x: clamp(dock.x), y: clamp(dock.y) },
      point: readPoint(KEYS[kind].point),
    }
  )
}

export const treePlacement = (): Placement =>
  readPlacement("tree") ?? { dock: { x: 1, y: 1 }, point: null }

/** The files share one saved spot, which the next one to open starts from. */
export function savePlacement(id: string, { dock, point }: Placement) {
  const keys = KEYS[kindOf(id)]
  localStorage.setItem(keys.dock, JSON.stringify(dock))
  if (point) localStorage.setItem(keys.point, JSON.stringify(point))
  else localStorage.removeItem(keys.point)
}

/** `below` is the file window on top, if any is open. */
export function filePlacement(
  file: string,
  placements: Placements,
  below: Placement | undefined
): Placement {
  if (below) {
    const point = cascade(below, placements)
    return { dock: freeDock(file, below.dock, placements), point }
  }
  const saved = readPlacement("code")
  if (saved) return { ...saved, dock: freeDock(file, saved.dock, placements) }
  // Across from the tree, so the two don't start on top of each other.
  const { x, y } = placements[TREE].dock
  return {
    dock: freeDock(file, { x: x < 0.5 ? 1 : 0, y }, placements),
    point: null,
  }
}

/** Steps toward the middle of the screen, where there's room for the window. */
function cascade(below: Placement, placements: Placements): Point {
  const taken = Object.values(placements).map(codePoint)
  const { width, height } = codeSize()
  let point = codePoint(below)
  for (let i = 0; i < taken.length; i++) {
    const isLeft = point.x + width / 2 < screenWidth() / 2
    const isAbove = point.y + height / 2 < window.innerHeight / 2
    point = {
      x: point.x + (isLeft ? CASCADE : -CASCADE),
      y: point.y + (isAbove ? CASCADE : -CASCADE),
    }
    const { x, y } = point
    if (!taken.some((other) => other.x === x && other.y === y)) break
  }
  return point
}

const screenWidth = () => document.documentElement.clientWidth

const codeSize = () => ({
  width: Math.min(SIZES.code.width, screenWidth() - CORNER * 2),
  height: Math.min(SIZES.code.height, window.innerHeight - CORNER * 2),
})

/** Where a file window is, even when only its corner is known. */
function codePoint({ dock, point }: Placement): Point {
  if (point) return point
  const { width, height } = codeSize()
  return {
    x: dock.x < 0.5 ? CORNER : screenWidth() - CORNER - width,
    y: dock.y < 0.5 ? CORNER : window.innerHeight - CORNER - height,
  }
}

const maxWidthOf = (id: string) =>
  id === TREE ? BUTTON_SIZE : MAX_BUTTON_WIDTH

/** The closest spot along the same edge that no other button is on. */
export function freeDock(id: string, dock: Dock, placements: Placements): Dock {
  const boxOf = (other: string, at: Dock) => {
    const width = maxWidthOf(other)
    return { ...homeOf(at, width), width }
  }
  const others = Object.entries(placements)
    .filter(([other]) => other !== id)
    .map(([other, placement]) => boxOf(other, placement.dock))
  const isFree = (at: Dock) => {
    const { left, top, width } = boxOf(id, at)
    return others.every(
      (other) =>
        left + width < other.left ||
        other.left + other.width < left ||
        Math.abs(top - other.top) > BUTTON_SIZE
    )
  }

  const space = freeSpace(maxWidthOf(id))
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
