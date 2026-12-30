import { useEffect, useState } from "react"

export function CopyButton({
  label,
  text,
}: {
  label: string
  text: () => string
}) {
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

  if (manual !== null)
    return (
      <textarea
        className="copy-fallback"
        aria-label={label}
        value={manual}
        readOnly
        autoFocus
        onFocus={(event) => event.target.select()}
        onBlur={() => setManual(null)}
      />
    )
  return (
    <button type="button" className="button copy-button" onClick={copy}>
      <span>{label}</span>
      {copied && <span>Copied</span>}
    </button>
  )
}
