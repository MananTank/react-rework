"use client"

import { type FormEvent, useReducer, useState } from "react"
import { Button } from "@workspace/ui/components/button"

function Player() {
  const [title, setTitle] = useState("Blue in Green")
  const [volume, setVolume] = useState(0.5)
  const [isPlaying, setIsPlaying] = useState(false)
  const [position, setPosition] = useState({ minutes: 2, seconds: 14 })

  return (
    <>
      <Button variant="secondary" onClick={() => setIsPlaying(!isPlaying)}>
        {isPlaying ? "Pause" : "Play"}
      </Button>
      <input
        aria-label="Title"
        className="w-32 border-b bg-transparent"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
      />
      <input
        aria-label="Volume"
        type="range"
        min={0}
        max={1}
        step={0.01}
        value={volume}
        onChange={(event) => setVolume(Number(event.target.value))}
      />
      <button
        type="button"
        className="tabular-nums"
        onClick={() => setPosition({ minutes: 0, seconds: 0 })}
      >
        {position.minutes}:{String(position.seconds).padStart(2, "0")}
      </button>
    </>
  )
}

export const StateCase = () => <Player />

function useToggle(initial: boolean) {
  const [isOn, setIsOn] = useState(initial)
  return [isOn, () => setIsOn((current) => !current)] as const
}

function Disclosure() {
  const [isOpen, toggle] = useToggle(false)
  return (
    <div>
      <button type="button" aria-expanded={isOpen} onClick={toggle}>
        {isOpen ? "Hide" : "Show"} details
      </button>
      {isOpen && <p className="mt-1">These are the details.</p>}
    </div>
  )
}

export const CustomHookCase = () => <Disclosure />

type CartState = { count: number; hasCoupon: boolean }

function cartReducer(cart: CartState, action: "add" | "remove" | "coupon") {
  if (action === "add") return { ...cart, count: cart.count + 1 }
  if (action === "remove") {
    return { ...cart, count: Math.max(0, cart.count - 1) }
  }
  return { ...cart, hasCoupon: !cart.hasCoupon }
}

function Cart() {
  const [cart, dispatch] = useReducer(cartReducer, {
    count: 1,
    hasCoupon: false,
  })
  return (
    <>
      <Button variant="secondary" onClick={() => dispatch("remove")}>
        Remove
      </Button>
      <Button variant="secondary" onClick={() => dispatch("add")}>
        Add
      </Button>
      <button type="button" onClick={() => dispatch("coupon")}>
        {cart.count === 0 ? "Empty cart" : `${cart.count} in the cart`}
        {cart.hasCoupon && ", 10% off"}
      </button>
    </>
  )
}

export const ReducerCase = () => <Cart />

const MESSAGES = {
  idle: "",
  sending: "Sending…",
  failed: "That address is already in use.",
  done: "Check your inbox.",
}

function SignUp() {
  const [status, setStatus] = useState<keyof typeof MESSAGES>("idle")
  const [email, setEmail] = useState("")

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    setStatus("sending")
    setTimeout(() => setStatus(email.includes("+") ? "failed" : "done"), 1000)
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-3">
      <input
        aria-label="Email"
        type="email"
        required
        placeholder="you@example.com"
        className="w-44 border-b bg-transparent"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <Button type="submit" loading={status === "sending"}>
        Sign up
      </Button>
      <p role="status">{MESSAGES[status]}</p>
    </form>
  )
}

export const FormCase = () => <SignUp />
