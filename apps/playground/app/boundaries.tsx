"use client"

import { Component, type ReactNode, Suspense, useState } from "react"
import { Button } from "@workspace/ui/components/button"

function Forecast({ city, degrees }: { city: string; degrees: number }) {
  return (
    <p>
      {city}, {degrees}°
    </p>
  )
}

export function SuspenseCase() {
  return (
    <Suspense fallback={<p>Outer fallback</p>}>
      <Forecast city="Lisbon" degrees={24} />
      <Suspense fallback={<p>Inner fallback</p>}>
        <Forecast city="Oslo" degrees={-3} />
      </Suspense>
    </Suspense>
  )
}

class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <>
        <p>Something went wrong.</p>
        <Button
          variant="secondary"
          onClick={() => this.setState({ error: null })}
        >
          Try again
        </Button>
      </>
    )
  }
}

function Fragile() {
  const [hasCrashed, setHasCrashed] = useState(false)
  if (hasCrashed) throw new Error("Crashed on purpose")
  return (
    <Button variant="destructive" onClick={() => setHasCrashed(true)}>
      Crash
    </Button>
  )
}

export function CrashCase() {
  return (
    <ErrorBoundary>
      <Fragile />
    </ErrorBoundary>
  )
}
