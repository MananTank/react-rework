"use client"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip"

function Toast({ message }: { message: string }) {
  return createPortal(
    <p
      role="status"
      className="fixed bottom-6 left-6 rounded-lg bg-foreground px-4 py-2 text-sm text-background"
    >
      {message}
    </p>,
    document.body
  )
}

export function PortalCase() {
  const [isShown, setIsShown] = useState(false)
  return (
    <>
      <Button variant="secondary" onClick={() => setIsShown(!isShown)}>
        {isShown ? "Hide" : "Show"} toast
      </Button>
      {isShown && <Toast message="Saved to your library" />}
    </>
  )
}

export function DialogCase() {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="secondary" />}>
        Open dialog
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Delete this project?</DialogTitle>
        <DialogDescription>This can&rsquo;t be undone.</DialogDescription>
      </DialogContent>
    </Dialog>
  )
}

function Menu({ items }: { items: string[] }) {
  const [isOpen, setIsOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!isOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setIsOpen(false)
    }
    document.addEventListener("pointerdown", onPointerDown)
    return () => document.removeEventListener("pointerdown", onPointerDown)
  }, [isOpen])

  return (
    <div ref={menu}>
      <Button
        variant="secondary"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        Menu
      </Button>
      {isOpen && (
        <ul className="mt-2 rounded-lg border p-2">
          {items.map((item) => (
            <li key={item} className="px-2 py-1">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export const MenuCase = () => <Menu items={["Rename", "Move", "Archive"]} />

export function TooltipCase() {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <Tooltip open={isOpen} onOpenChange={setIsOpen}>
      <TooltipTrigger render={<Button variant="secondary" />}>
        Hover me
      </TooltipTrigger>
      <TooltipContent>Easy to lose while inspecting</TooltipContent>
    </Tooltip>
  )
}
