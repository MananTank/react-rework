import { useEffect } from "react"
import type { Space } from "../../engine/spacing/geometry.ts"
import { refreshSpacing } from "../../store.ts"

/** Follow the selected gap as its layout changes, even when it's offscreen. */
export function useInspection(space: Space | undefined) {
  useEffect(() => {
    if (!space) return
    let frame = 0
    let resized = false
    const schedule = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        refreshSpacing(space, resized)
        resized = false
      })
    }
    const resize = () => {
      resized = true
      schedule()
    }
    const observer = new ResizeObserver(schedule)
    for (const source of space.sources) {
      for (const element of source.instances ?? [source.element]) {
        observer.observe(element)
        if (element.parentElement) observer.observe(element.parentElement)
      }
    }
    window.addEventListener("scroll", schedule, true)
    window.addEventListener("resize", resize)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener("scroll", schedule, true)
      window.removeEventListener("resize", resize)
    }
  }, [space])
}
