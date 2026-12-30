export type Box = { left: number; top: number; width: number; height: number }

const GLIDE_MS = 140
/** Enough to go from an element to a space, which are drawn separately. */
const FORGET_MS = 100

// Only one highlight has the label at a time, so they all share this.
let painted: Box | null = null
let leftAt = 0
/** How far from its target it started, or null when it's not moving. */
let offset: Box | null = null
let startedAt = 0

/** Begins at the last painted place, even when that was halfway to another. */
export function startGlide(target: Box, isAnimated: boolean) {
  const now = performance.now()
  startedAt = now
  offset =
    isAnimated &&
    painted &&
    now - leftAt < FORGET_MS &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
      ? {
          left: painted.left - target.left,
          top: painted.top - target.top,
          width: painted.width - target.width,
          height: painted.height - target.height,
        }
      : null
}

/** Where to paint it now. The target itself can move in the meantime. */
export function glide({ left, top, width, height }: Box) {
  const t = (performance.now() - startedAt) / GLIDE_MS
  if (t >= 1) offset = null
  const remaining = offset ? (1 - t) ** 3 : 0
  const from = offset ?? { left: 0, top: 0, width: 0, height: 0 }
  painted = {
    left: left + from.left * remaining,
    top: top + from.top * remaining,
    width: width + from.width * remaining,
    height: height + from.height * remaining,
  }
  return { box: painted, isMoving: offset !== null }
}

/** The next one can still start from here, if it comes right away. */
export function leaveGlide() {
  leftAt = performance.now()
}
