import { type RefObject, useEffect, useLayoutEffect } from "react"
import { neededHeight } from "./placement.ts"
import { shareRoom, sumOf } from "./share-room.ts"

/** Below the contents of an open section. */
const MARGIN = 12
/** Three rows. The panel gets higher before an open section is lower. */
const LEAST = 108
/**
 * On a page too low for that they shrink further, down to less than a row. Then
 * the panel does have to scroll, so they may as well be usable.
 */
const CRAMPED = 24
const LEAST_CRAMPED = 72
/** The code, until the panel is resized. Then it gets what others don't need. */
const CODE = 220
const FOLD_MS = 300

/**
 * Divides the panel's height between the open sections, which scroll what
 * doesn't fit. So the panel itself never has to, and is only as high as they
 * need. `room` is an element that's as high as the panel can be.
 */
export function useFitSections(room: RefObject<HTMLElement | null>) {
  // Sections come and go with the store, which also renders the caller.
  useLayoutEffect(() => {
    if (room.current) fit(room.current)
  })

  useEffect(() => {
    const el = room.current
    const panel = el?.closest<HTMLElement>(".panel")
    if (!el || !panel) return
    const refit = () => fit(el)
    const roomObserver = new ResizeObserver(refit)
    roomObserver.observe(el)
    const sizedObserver = new MutationObserver(refit)
    sizedObserver.observe(panel, { attributeFilter: ["data-sized"] })
    return () => {
      roomObserver.disconnect()
      sizedObserver.disconnect()
      panel.style.removeProperty("--least")
      panel.style.removeProperty("--held")
      panel.style.removeProperty("--most")
    }
  }, [room])

  // Some contents change by themselves, like a text field that's typed in.
  useEffect(() => {
    let frame = 0
    // Not right away, since what this resizes is observed as well.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => room.current && fit(room.current))
    })
    const contents = room.current?.parentElement?.querySelectorAll(
      ".section-fit, .details-empty"
    )
    for (const content of contents ?? []) observer.observe(content)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  })
}

const foldTimers = new WeakMap<Element, number>()

function fit(room: HTMLElement) {
  const body = room.parentElement
  const panel = room.closest<HTMLElement>(".panel")
  if (!body || !panel) return
  const isSized = "sized" in panel.dataset

  const sections = [...body.querySelectorAll<HTMLElement>(".section")].map(
    (el) => {
      const box = el.querySelector<HTMLElement>(".section-body")!
      const content = el.querySelector(".section-fit")
      const need = content ? Math.ceil(heightOf(content)) : CODE
      return { el, box, isOpen: "open" in el.dataset, content, need }
    }
  )
  const open = sections.filter(({ isOpen }) => isOpen)
  const others = [...body.children].filter((child) => child !== room)
  // Titles, lines and margins, which are always there in full.
  const fixed =
    sumOf(others.map(heightOf)) -
    sumOf(sections.map(({ box }) => heightOf(box))) +
    open.length * MARGIN

  // First of all, or changes from here on would skip their transition.
  const hasFolded = sections.some(
    ({ box, isOpen }) => box.style.height && isOpen !== isUnfolded(box)
  )
  if (hasFolded) {
    clearTimeout(foldTimers.get(body))
    body.dataset.folding = ""
    const end = () => delete body.dataset.folding
    foldTimers.set(body, window.setTimeout(end, FOLD_MS))
  }
  const needs = open.map(({ need }) => need)
  const atLeast = (height: number) =>
    sumOf(needs.map((need) => Math.min(need, height)))
  const hasCode = open.some(({ content }) => !content)
  const least = fixed + atLeast(LEAST)
  panel.style.setProperty("--least", `${least}px`)
  panel.style.setProperty(
    "--held",
    `${Math.max(least, neededHeight(panel).held)}px`
  )
  panel.style.setProperty(
    "--most",
    hasCode ? "Infinity" : `${fixed + sumOf(needs)}px`
  )

  // Only now, since the least height can add to it.
  const free = heightOf(room) - fixed
  const isCramped = free < atLeast(CRAMPED)
  body.toggleAttribute("data-cramped", isCramped)
  const wants = open.map(({ content, need }) =>
    !content && isSized ? Infinity : need
  )
  const shares = isCramped
    ? needs.map((need) => Math.min(need, LEAST_CRAMPED))
    : shareRoom(wants, free)

  for (const { box, isOpen } of sections) if (!isOpen) box.style.height = "0px"
  open.forEach(({ box }, index) => {
    const height = `${shares[index] + MARGIN}px`
    box.style.height = height
    // Kept while it's folded, so the contents don't get squeezed.
    box.style.setProperty("--content-height", height)
  })
}

const isUnfolded = (box: HTMLElement) => box.style.height !== "0px"

const heightOf = (el: Element) => el.getBoundingClientRect().height
