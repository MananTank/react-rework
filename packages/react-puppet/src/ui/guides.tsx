import type { CSSProperties, Ref } from "react"

type Box = Pick<DOMRect, "left" | "top" | "width" | "height">

/** The variables that place the guides around a box. */
export const edgesOf = ({ left, top, width, height }: Box) => ({
  "--x1": `${left}px`,
  "--y1": `${top}px`,
  "--x2": `${left + width}px`,
  "--y2": `${top + height}px`,
})

/** Dashed lines across the page along each edge, to see what lines up. */
export function Guides({
  ref,
  edges,
}: {
  ref?: Ref<HTMLDivElement>
  edges?: ReturnType<typeof edgesOf>
}) {
  return (
    <div ref={ref} className="guides" style={edges as CSSProperties}>
      <div className="guide-row" />
      <div className="guide-row" data-end />
      <div className="guide-column" />
      <div className="guide-column" data-end />
    </div>
  )
}
