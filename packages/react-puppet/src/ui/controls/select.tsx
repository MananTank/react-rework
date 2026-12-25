// Adapted from DialKit, MIT © 2026 Josh Puckett. See LICENSE-dialkit.
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react"
import { Icon } from "../icons.tsx"
import { itemForKey, place } from "./popup.ts"
import type { Option } from "./segmented.tsx"

export function Select({
  label,
  name,
  options,
  value,
  onChange,
}: {
  label: string
  name: string
  options: Option<string>[]
  value: string | undefined
  onChange: (value: string) => void
}) {
  const [isOpen, setIsOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const menuId = useId()
  const selected = options.find((option) => option.value === value)

  useEffect(() => {
    const button = trigger.current
    const popup = menu.current
    if (!isOpen || !button || !popup) return
    // The top layer is the only place the scrolling panel can't clip it.
    popup.showPopover()
    place(popup, button.getBoundingClientRect())
    const items = popup.querySelectorAll<HTMLElement>("[role=option]")
    const current = popup.querySelector<HTMLElement>("[aria-selected=true]")
    ;(current ?? items[0])?.focus()

    const onMove = () => place(popup, button.getBoundingClientRect())
    const root = button.getRootNode()
    root.addEventListener("scroll", onMove, { capture: true, passive: true })
    window.addEventListener("resize", onMove)
    return () => {
      root.removeEventListener("scroll", onMove, { capture: true })
      window.removeEventListener("resize", onMove)
      if (popup.isConnected) popup.hidePopover()
    }
  }, [isOpen])

  const close = () => {
    setIsOpen(false)
    trigger.current?.focus({ preventScroll: true })
  }

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.key === "Escape" || event.key === "Tab") {
      // Tab carries on from the trigger, as if the menu had never opened.
      if (event.key === "Escape") event.preventDefault()
      close()
      return
    }
    const items = [
      ...event.currentTarget.querySelectorAll<HTMLElement>("[role=option]"),
    ]
    const next = itemForKey(event.key, items, event.target as HTMLElement)
    if (!next) return
    event.preventDefault()
    next.focus()
  }

  return (
    <div>
      <button
        ref={trigger}
        type="button"
        className="row-control select-trigger"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={menuId}
        // Keeps the focus in the menu, so this press doesn't close it first.
        onMouseDown={(event) => {
          if (isOpen) event.preventDefault()
        }}
        onClick={() => (isOpen ? close() : setIsOpen(true))}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
          event.preventDefault()
          setIsOpen(true)
        }}
      >
        <span className="row-label" title={name}>
          {label}
        </span>
        <span className="select-value" data-unset={!value || undefined}>
          {selected?.label ?? value ?? "Not set"}
        </span>
        <Icon name="expand" />
      </button>
      <div
        ref={menu}
        id={menuId}
        popover="manual"
        className="select-menu"
        role="listbox"
        aria-label={label}
        data-takes-escape
        onKeyDown={onMenuKeyDown}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setIsOpen(false)
          }
        }}
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={option.value === value}
            title={option.value}
            onClick={() => {
              close()
              if (option.value !== value) onChange(option.value)
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  )
}
