import type { ComponentProps, MouseEventHandler } from "react"
import { Icon } from "./icons.tsx"

export function HeaderButton({
  icon,
  label,
  onClick,
}: {
  icon: ComponentProps<typeof Icon>["name"]
  label: string
  onClick: MouseEventHandler<HTMLButtonElement>
}) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  )
}
