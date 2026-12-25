import { hostNodes, type TreeNode } from "../engine/tree.ts"

/** Leaves room for the outline's label. */
const LABEL_SPACE = 28

/** Scrolls the page to the first of these, unless one is already in view. */
export function reveal(nodes: TreeNode[]) {
  const elements = nodes
    .flatMap(hostNodes)
    .map((host) => (host instanceof Element ? host : host.parentElement))
  const windows = toolWindows()
  // Unlike a position, this also knows what a scrolling list cuts off.
  const observer = new IntersectionObserver((entries) => {
    observer.disconnect()
    const isSeen = ({ intersectionRect: part }: IntersectionObserverEntry) =>
      part.width > 0 &&
      part.height > 0 &&
      !windows.some((window) => covers(window, part))
    if (entries.some(isSeen)) return
    const first = entries.find(
      ({ boundingClientRect: { width, height } }) => width > 0 && height > 0
    )
    if (first) scrollTo(first.target, windows)
  })
  for (const element of elements) if (element) observer.observe(element)
}

const toolWindows = () =>
  [
    ...(document
      .querySelector("react-puppet")
      ?.shadowRoot?.querySelectorAll(".panel") ?? []),
  ].map((window) => window.getBoundingClientRect())

const covers = (window: DOMRect, part: DOMRectReadOnly) =>
  window.left <= part.left &&
  window.right >= part.right &&
  window.top <= part.top &&
  window.bottom >= part.bottom

/**
 * Ends up in the middle of the screen. If one of the tool's windows would hide
 * all of it there, it's the middle of the space above or below them instead.
 */
function scrollTo(element: Element, windows: DOMRect[]) {
  const { left, right, width, height } = element.getBoundingClientRect()
  const centered = new DOMRect(left, (innerHeight - height) / 2, width, height)
  const isHidden = windows.some((window) => covers(window, centered))
  const beside = windows.filter(
    (window) => isHidden && window.left < right && window.right > left
  )
  const above = Math.min(innerHeight, ...beside.map(({ top }) => top))
  const below = innerHeight - Math.max(0, ...beside.map(({ bottom }) => bottom))
  const isAbove = above >= below
  const isTall = height + LABEL_SPACE > Math.max(above, below)

  // More than this would push it out of a small scrolling list.
  const room = Math.max(0, scrollerOf(element).clientHeight - height)
  const top = (isAbove ? 0 : innerHeight - below) + (isTall ? LABEL_SPACE : 0)
  const bottom = isAbove ? innerHeight - above : 0

  const { style } = element as HTMLElement | SVGElement
  const before = element.getAttribute("style")
  style.scrollMarginTop = `${Math.min(top, room)}px`
  style.scrollMarginBottom = `${Math.min(bottom, room)}px`
  element.scrollIntoView({
    block: isTall ? "start" : "center",
    inline: "nearest",
    // Even on a page that asks for smooth scrolling in its own CSS.
    behavior: "instant",
  })
  // The page gets its own style back. Chrome leaves an empty attribute behind
  // unless it's written before it's removed.
  element.setAttribute("style", before ?? "")
  if (before === null) element.removeAttribute("style")
}

function scrollerOf(element: Element) {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const isScroller = /auto|scroll/.test(getComputedStyle(at).overflowY)
    if (isScroller && at.scrollHeight > at.clientHeight) return at
  }
  return document.documentElement
}
