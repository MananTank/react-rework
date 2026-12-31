// Adapted from DialKit, MIT © 2026 Josh Puckett. See LICENSE-dialkit.
import { useRef, useState } from "react"

const HEX = /^#(?:[\da-f]{3}|[\da-f]{6})$/i

export function TextRow({
  label,
  name,
  value,
  onChange,
}: {
  label: string
  name: string
  value: string | undefined
  onChange: (value: string | undefined) => void
}) {
  const before = useRef(value)
  const [isChanged, setIsChanged] = useState(false)

  return (
    <label className="row-control text-row">
      <span className="row-label" title={name}>
        {label}
      </span>
      <textarea
        rows={1}
        spellCheck={false}
        placeholder="Not set"
        value={value ?? ""}
        // The first Escape takes back what was typed, the next closes the panel.
        data-takes-escape={isChanged || undefined}
        onFocus={() => {
          before.current = value
        }}
        onBlur={() => setIsChanged(false)}
        onChange={(event) => {
          setIsChanged(true)
          onChange(event.target.value)
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !isChanged) return
          setIsChanged(false)
          onChange(before.current)
        }}
      />
      {value && HEX.test(value) && (
        <input
          type="color"
          className="swatch"
          aria-label={`${label} color`}
          value={longHex(value)}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  )
}

/** The browser's picker only reads #rrggbb. */
const longHex = (hex: string) =>
  hex.length === 4 ? hex.replace(/[\da-f]/gi, "$&$&") : hex
