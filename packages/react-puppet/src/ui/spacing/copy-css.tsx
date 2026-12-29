import { useEffect, useState } from "react"
import { spacingEdits } from "../../engine/spacing/edits.ts"

export function CopyCss() {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    try {
      await navigator.clipboard.writeText(spacingEdits.css())
      setCopied(true)
    } catch {
      setManual(true)
    }
  }

  if (manual)
    return (
      <textarea
        className="spacing-css"
        aria-label="Spacing CSS to copy"
        value={spacingEdits.css()}
        readOnly
        autoFocus
        onFocus={(event) => event.target.select()}
        onBlur={() => setManual(false)}
      />
    )
  return (
    <button type="button" className="button" onClick={copy}>
      {copied ? "Copied" : "Copy CSS"}
    </button>
  )
}
