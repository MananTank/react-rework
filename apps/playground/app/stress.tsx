"use client"

import { type ReactNode, useEffect, useState } from "react"
import { Button } from "@workspace/ui/components/button"

const TICK_MS = 50

function Ticker({ label, ticks }: { label: string; ticks: number }) {
  return (
    <p className="tabular-nums">
      {label}: {ticks}
    </p>
  )
}

export function TickerCase() {
  const [isRunning, setIsRunning] = useState(false)
  const [ticks, setTicks] = useState(0)

  useEffect(() => {
    if (!isRunning) return
    const timer = setInterval(() => setTicks((count) => count + 1), TICK_MS)
    return () => clearInterval(timer)
  }, [isRunning])

  return (
    <>
      <Button variant="secondary" onClick={() => setIsRunning(!isRunning)}>
        {isRunning ? "Stop" : "Start"}
      </Button>
      <Ticker label="Ticks" ticks={ticks} />
    </>
  )
}

export function ShortcutCase() {
  const [presses, setPresses] = useState(0)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "k") setPresses((count) => count + 1)
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <p>
      The page heard <kbd className="font-mono">k</kbd> {presses} times
    </p>
  )
}

const DEPTH = 24

function Layer({ depth, children }: { depth: number; children: ReactNode }) {
  return (
    <div className="border p-[3px]" data-depth={depth}>
      {depth < DEPTH ? <Layer depth={depth + 1}>{children}</Layer> : children}
    </div>
  )
}

export function DeepCase() {
  return (
    <Layer depth={1}>
      <span className="px-2">Center</span>
    </Layer>
  )
}

const ROWS = Array.from({ length: 500 }, (_, index) => index + 1)

function Row({ number }: { number: number }) {
  return <li>Row {number}</li>
}

export function LongListCase() {
  const [isShown, setIsShown] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setIsShown(!isShown)}>
        {isShown ? "Hide" : "Show"} 500 rows
      </Button>
      {isShown && (
        <ul className="h-40 w-full overflow-auto border-y">
          {ROWS.map((number) => (
            <Row key={number} number={number} />
          ))}
        </ul>
      )}
    </>
  )
}
