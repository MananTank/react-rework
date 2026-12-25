import type { ComponentProps } from "react"
import { Icon } from "./icons.tsx"

/** What the button shows, and what a shrinking window fades into. */
export function DockFace({
  icon,
  text,
  isUnsaved = false,
}: {
  icon: ComponentProps<typeof Icon>["name"]
  text?: string
  isUnsaved?: boolean
}) {
  return (
    <span className="dock-face">
      <Icon name={icon} />
      {text && <span className="dock-name">{text}</span>}
      {isUnsaved && <span className="unsaved" />}
    </span>
  )
}
