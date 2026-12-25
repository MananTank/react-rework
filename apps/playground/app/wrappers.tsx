"use client"

import { motion } from "motion/react"
import {
  Component,
  createContext,
  lazy,
  memo,
  type ReactNode,
  Suspense,
  useContext,
  useState,
} from "react"
import { Button } from "@workspace/ui/components/button"

const Chip = memo(function Chip({ label }: { label: string }) {
  return <span className="rounded-md border px-2 py-1">{label}</span>
})

const NeverUpdates = memo(
  function NeverUpdates({ label }: { label: string }) {
    return <span className="rounded-md border px-2 py-1">{label}</span>
  },
  () => true
)

export function MemoCase() {
  const [renders, setRenders] = useState(0)
  return (
    <>
      <Chip label={`Chip ${renders}`} />
      <NeverUpdates label={`Never updates ${renders}`} />
      <Button variant="secondary" onClick={() => setRenders(renders + 1)}>
        Render
      </Button>
    </>
  )
}

class Thermostat extends Component<{ room: string }, { degrees: number }> {
  state = { degrees: 21 }

  render() {
    return (
      <Button
        variant="secondary"
        onClick={() =>
          this.setState(({ degrees }) => ({ degrees: degrees + 1 }))
        }
      >
        {this.props.room}, {this.state.degrees}°
      </Button>
    )
  }
}

export const ClassCase = () => <Thermostat room="Studio" />

type Tone = "calm" | "warning" | "critical"

const TONES: Record<Tone, string> = {
  calm: "#22c55e",
  warning: "#eab308",
  critical: "#ef4444",
}

const ToneContext = createContext<Tone>("calm")

function ToneProvider({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <ToneContext value={tone}>{children}</ToneContext>
}

function Badge({ children }: { children: ReactNode }) {
  const tone = useContext(ToneContext)
  return (
    <span className="flex items-center gap-2 rounded-md border px-2 py-1">
      <span
        className="size-2 rounded-full"
        style={{ background: TONES[tone] }}
      />
      {children}
    </span>
  )
}

export function ContextCase() {
  return (
    <ToneProvider tone="calm">
      <Badge>Servers</Badge>
      <Badge>Database</Badge>
    </ToneProvider>
  )
}

function Pair() {
  return (
    <>
      <span>One</span>
      <span>Two</span>
    </>
  )
}

function Nothing() {
  return null
}

export function FragmentCase() {
  return (
    <>
      <Pair />
      <Nothing />
    </>
  )
}

const LazyNote = lazy(() => import("./lazy-note"))

export function LazyCase() {
  const [isShown, setIsShown] = useState(false)
  if (!isShown) {
    return (
      <Button variant="secondary" onClick={() => setIsShown(true)}>
        Load
      </Button>
    )
  }
  return (
    <Suspense fallback={<p>Loading the note…</p>}>
      <LazyNote text="Loaded on demand." />
    </Suspense>
  )
}

export function LibraryCase() {
  return (
    <motion.div
      className="size-10 rounded-lg bg-foreground"
      whileHover={{ rotate: 45 }}
      transition={{ type: "spring", stiffness: 200, damping: 12 }}
    />
  )
}
