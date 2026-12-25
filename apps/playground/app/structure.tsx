"use client"

import { type Ref, useEffect, useRef, useState } from "react"
import { Button } from "@workspace/ui/components/button"

const TRACKS = ["So What", "Freddie Freeloader", "All Blues"]

function Track({ name }: { name: string }) {
  const [likes, setLikes] = useState(0)
  return (
    <li className="flex justify-between gap-4 border-b py-1.5">
      {name}
      <button
        type="button"
        className="tabular-nums"
        onClick={() => setLikes(likes + 1)}
      >
        {likes} likes
      </button>
    </li>
  )
}

export function ListCase() {
  return (
    <ul className="w-full">
      {TRACKS.map((name) => (
        <Track key={name} name={name} />
      ))}
    </ul>
  )
}

function Resident({ onCount }: { onCount: (change: number) => void }) {
  useEffect(() => {
    onCount(1)
    return () => onCount(-1)
  }, [onCount])
  return <span className="rounded-md border px-2 py-1">Resident</span>
}

export function MountCase() {
  const [mounted, setMounted] = useState(0)
  const [onCount] = useState(
    () => (change: number) => setMounted((count) => count + change)
  )
  return (
    <>
      <Resident onCount={onCount} />
      <Resident onCount={onCount} />
      <p>{mounted} mounted</p>
    </>
  )
}

function Field({
  ref,
  placeholder,
}: {
  ref: Ref<HTMLInputElement>
  placeholder: string
}) {
  return (
    <input
      ref={ref}
      aria-label={placeholder}
      placeholder={placeholder}
      className="w-28 border-b bg-transparent"
    />
  )
}

export function RefCase() {
  const field = useRef<HTMLInputElement>(null)
  return (
    <>
      <Field ref={field} placeholder="Field" />
      <Button variant="secondary" onClick={() => field.current?.focus()}>
        Focus
      </Button>
    </>
  )
}

const BARS = [20, 44, 32, 56, 40]

export function SvgCase() {
  return (
    <svg viewBox="0 0 120 60" width="180" height="90" role="img">
      <title>Bar chart</title>
      {BARS.map((height, index) => (
        <rect
          key={height}
          x={index * 24}
          y={60 - height}
          width={18}
          height={height}
          rx={3}
          fill="currentColor"
        />
      ))}
    </svg>
  )
}
