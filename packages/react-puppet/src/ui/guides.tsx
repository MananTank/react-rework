import type { CSSProperties, Ref } from "react"

/** Where the edges are, as CSS lengths from the top left of the page's view. */
export type Edges = Record<"--x1" | "--y1" | "--x2" | "--y2", string>

/** Dashed lines across the page along each edge, to see what lines up. */
export function Guides({
  ref,
  edges,
}: {
  ref?: Ref<HTMLDivElement>
  edges?: Edges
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
