"use client"

import { useState } from "react"
import { Button } from "@workspace/ui/components/button"

type Shape = "square" | "rounded" | "pill"

const SIZES = { small: 64, medium: 190, large: 112 }

function Specimen({
  label,
  description,
  isActive,
  align = "start",
  shape = "rounded",
  size = "medium",
  color,
  opacity,
  rotation,
  borderWidth,
  shadow,
  tags,
  onSelect,
}: {
  label: string
  description: string
  isActive: boolean
  align?: "start" | "end"
  shape?: Shape
  size?: keyof typeof SIZES
  color: string
  opacity: number
  rotation: number
  /** Not passed below, so the tool should offer it as not set. */
  borderWidth?: number
  shadow: { y: number; blur: number }
  tags: string[]
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full items-center gap-4 text-start"
      style={{ justifyContent: align }}
    >
      <span
        className="shrink-0"
        style={{
          width: SIZES[size],
          height: SIZES[size],
          borderRadius: { square: 0, rounded: 33, pill: 999 }[shape],
          border: `${borderWidth ?? 0}px solid currentColor`,
          background: color,
          opacity,
          rotate: `${rotation}deg`,
          boxShadow: `0 ${shadow.y}px ${shadow.blur}px rgb(0 0 0 / 0.3)`,
        }}
      />
      <span>
        <b className="font-medium">
          {label} {isActive && "(active)"}
        </b>
        <br />
        {description}
        <br />
        <span className="text-muted-foreground">{tags.join(", ")}</span>
      </span>
    </button>
  )
}

export function PropTypesCase() {
  const [selections, setSelections] = useState(0)
  return (
    <Specimen
      label="Specimen"
      description={`Selected ${selections} times`}
      isActive
      color="#f41fa6"
      opacity={0.79}
      rotation={-6}
      shadow={{ y: 4, blur: 12 }}
      tags={["first", "second"]}
      onSelect={() => setSelections((count) => count + 1)}
    />
  )
}

export function SharedButtonCase() {
  return (
    <>
      <Button>Save</Button>
      <Button variant="secondary" size="compact">
        Cancel
      </Button>
      <Button disabled>Disabled</Button>
    </>
  )
}

function Untyped(props: Record<string, string | number | boolean | null>) {
  return (
    <code className="font-mono text-xs break-all">{JSON.stringify(props)}</code>
  )
}

export function UntypedCase() {
  return (
    <Untyped
      title="A long title that needs more than one line in the panel to fit"
      count={1200}
      ratio={0.25}
      isNew={false}
      missing={null}
    />
  )
}
