import { type ComponentProps, type ReactNode, useState } from "react"
import { bringToFront, moveWindow, stopSpacing, usePuppet } from "../store.ts"
import { DockButton } from "./dock-button.tsx"
import { FloatingWindow } from "./floating-window.tsx"
import type { Icon } from "./icons.tsx"
import { TREE, type WindowId } from "./placement.ts"

/** A round button that grows into a window and back. */
export function Surface({
  id,
  label,
  icon,
  isUnsaved,
  buttonLabel,
  isActive,
  isExpanded,
  takesFocus = false,
  onHover,
  onPress,
  children,
}: {
  id: WindowId
  label: string
  icon: ComponentProps<typeof Icon>["name"]
  isUnsaved?: boolean
  buttonLabel: string
  isActive?: boolean
  isExpanded: boolean
  /** Whether it takes the focus when it first shows up. */
  takesFocus?: boolean
  onHover?: () => void
  onPress: () => void
  children: ReactNode
}) {
  const { front, placements, spacing } = usePuppet()
  const placement = placements[id]
  const [isWindowShown, setIsWindowShown] = useState(isExpanded)
  if (isExpanded && !isWindowShown) setIsWindowShown(true)

  /** The button and the window hand the focus to each other. */
  const [hasFocus, setHasFocus] = useState(takesFocus)

  if (!isWindowShown) {
    return (
      <DockButton
        icon={icon}
        isUnsaved={isUnsaved}
        label={buttonLabel}
        isActive={isActive}
        dock={placement.dock}
        hasFocus={hasFocus}
        onDock={(dock) => moveWindow(id, { dock, point: null })}
        onHover={onHover}
        onPress={(isKeyboard) => {
          if (isKeyboard) setHasFocus(true)
          onPress()
        }}
      />
    )
  }
  return (
    <FloatingWindow
      id={id}
      label={label}
      icon={icon}
      isUnsaved={isUnsaved}
      isInFront={front === id}
      isExpanded={isExpanded}
      placement={placement}
      hasFocus={hasFocus}
      // The button follows, so the window shrinks toward a spot nearby.
      onMove={(point, dock) => moveWindow(id, { dock, point })}
      onCollapsed={(hadFocus) => {
        // Keep the compact panel's size until it has shrunk into the button.
        if (id === TREE && spacing) stopSpacing()
        setHasFocus(hadFocus)
        setIsWindowShown(false)
      }}
      onFront={() => bringToFront(id)}
      onPress={onPress}
    >
      {children}
    </FloatingWindow>
  )
}
