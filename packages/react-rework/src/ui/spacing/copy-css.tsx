import { spacingEdits } from "../../engine/spacing/edits.ts"
import { CopyButton } from "../copy-button.tsx"

export function CopyCss() {
  return <CopyButton label="Copy CSS" text={() => spacingEdits.css()} />
}
