import type { ComponentProps, MouseEventHandler } from "react"
import { Icon } from "./icons.tsx"

export function HeaderButton({
  icon,
  label,
  isPressed,
  onClick,
}: {
  icon: ComponentProps<typeof Icon>["name"]
  label: string
  /** Only for a button that switches something on and off. */
  isPressed?: boolean
  onClick: MouseEventHandler<HTMLButtonElement>
}) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-pressed={isPressed}
      title={label}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  )
}
