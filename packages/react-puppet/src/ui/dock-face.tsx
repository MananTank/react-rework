import type { ComponentProps } from "react"
import { Icon } from "./icons.tsx"

/** What the button shows, and what a shrinking window fades into. */
export function DockFace({
  icon,
  isUnsaved = false,
}: {
  icon: ComponentProps<typeof Icon>["name"]
  isUnsaved?: boolean
}) {
  return (
    <span className="dock-face">
      <Icon name={icon} />
      {isUnsaved && <span className="unsaved" />}
    </span>
  )
}
