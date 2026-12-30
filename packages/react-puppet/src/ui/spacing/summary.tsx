import type { Reading } from "../../engine/spacing/geometry.ts"

export function SpacingSummary({ reading }: { reading: Reading }) {
  return (
    <>
      {reading.space.kind}
      <span>{Math.round(reading.size * 100) / 100}px</span>
    </>
  )
}
