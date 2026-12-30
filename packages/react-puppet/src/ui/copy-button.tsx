import { useEffect, useState } from "react"
import { HeaderButton } from "./header-button.tsx"

type CopyProps = { label: string; text: () => string }

function useCopy(text: () => string) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState<string | null>(null)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  async function copy() {
    const value = text()
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setManual(value)
    }
  }
  return { copied, copy, manual, dismiss: () => setManual(null) }
}

export function CopyButton({ label, text }: CopyProps) {
  const { copied, copy, manual, dismiss } = useCopy(text)
  if (manual !== null)
    return <CopyFallback label={label} text={manual} onDone={dismiss} />
  return (
    <button type="button" className="button copy-button" onClick={copy}>
      <span>{label}</span>
      {copied && <span>Copied</span>}
    </button>
  )
}

export function CopyIconButton({ label, text }: CopyProps) {
  const { copied, copy, manual, dismiss } = useCopy(text)
  if (manual !== null)
    return <CopyFallback label={label} text={manual} onDone={dismiss} />
  return (
    <HeaderButton
      icon={copied ? "check" : "duplicate"}
      label={copied ? "Copied" : label}
      onClick={copy}
    />
  )
}

/** The browser didn't allow it, so it's selected and ready for Cmd+C. */
function CopyFallback({
  label,
  text,
  onDone,
}: {
  label: string
  text: string
  onDone: () => void
}) {
  return (
    <textarea
      className="copy-fallback"
      aria-label={label}
      value={text}
      readOnly
      autoFocus
      onFocus={(event) => event.target.select()}
      onBlur={onDone}
    />
  )
}
