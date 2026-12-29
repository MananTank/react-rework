import type { PropWrite } from "../../server/protocol.ts"
import type { ChangeOf } from "../overrides.ts"
import type { Source } from "./geometry.ts"

type Spacing = ChangeOf<"spacing">

// Keep the variant and important modifier on the utility that actually won.
// An axis or side overriding a shorthand leaves its other dimensions alone.
const utilities: Partial<Record<Source["property"], string>> = {
  "column-gap": "gap-x",
  "row-gap": "gap-y",
  "margin-left": "ml",
  "margin-right": "mr",
  "margin-top": "mt",
  "margin-bottom": "mb",
  "padding-left": "pl",
  "padding-right": "pr",
  "padding-top": "pt",
  "padding-bottom": "pb",
  "line-height": "leading",
  width: "w",
  height: "h",
  "min-width": "min-w",
  "min-height": "min-h",
  "flex-basis": "basis",
}

function utilityFor({ source, to }: Spacing) {
  const { origin, property, initial, distribution, freezeFlex } = source
  if (!origin?.utility || distribution) return null
  const match = origin.label.match(
    /^((?:.*:)?!?)-?(gap-[xy]|gap|[mp][xytrblse]?|leading|size|min-w|min-h|w|h|basis|flex)-(.+?)(!?)$/
  )
  const name = utilities[property]
  if (!match || !name) return null
  const [, variant, original, amount, important] = match
  if (freezeFlex) {
    if (original !== "flex") return null
    return { replace: true, token: `${variant}flex-[0_0_${to}px]${important}` }
  }
  const logical = /^[mp][se]$/.test(original) && original[0] === name[0]
  const replace = original === name || logical
  if (!replace && !/^(gap|[mp][xy]?|size)$/.test(original)) return null

  // Only use the project's scale if the original class proves its size.
  const units = Math.abs((to * Number(amount)) / initial)
  const scaled =
    origin.detail.includes("var(--spacing)") && Number.isInteger(units * 2)
  const size = scaled ? String(units) : `[${Math.abs(to)}px]`
  const sign = to < 0 ? "-" : ""
  const token = `${variant}${sign}${logical ? original : name}-${size}${important}`
  return { replace, token }
}

/** Several sliders can share one class list or a new style attribute. */
export function spacingWrites(
  changes: Spacing[],
  props: Record<string, unknown>
): PropWrite[] | string {
  const { className, style } = props
  const classes = typeof className === "string" ? className.split(/(\s+)/) : []
  const inline = (style ?? {}) as Record<string, unknown>
  const values: Record<string, string | number> = {}
  for (const change of changes) {
    const { source, to } = change
    const { property, origin, freezeFlex, distribution } = source
    const utility = utilityFor(change)
    if (utility && origin) {
      const index = classes.indexOf(origin.label)
      if (index < 0 || classes.lastIndexOf(origin.label) !== index)
        return "The utility no longer matches the element. Inspect it again."
      if (utility.replace) classes[index] = utility.token
      else classes.splice(index + 1, 0, " ", utility.token)
      continue
    }

    // A stylesheet can affect unrelated elements. Put the override on this
    // JSX node, preserving the rest of its style object and any expressions.
    if (origin?.important)
      return "The CSS rule uses !important. Use Copy CSS to override it."
    if (distribution)
      values[
        distribution === "justify-content" ? "justifyContent" : "alignContent"
      ] = "start"
    if (freezeFlex) {
      if (
        "flex" in inline &&
        !(
          "flexGrow" in inline ||
          "flexShrink" in inline ||
          "flexBasis" in inline
        )
      ) {
        values.flex = "none"
      } else {
        values.flexGrow = 0
        values.flexShrink = 0
        values.flexBasis = "auto"
      }
    }
    const name = property.replace(/-([a-z])/g, (_, letter: string) =>
      letter.toUpperCase()
    )
    // React interprets a numeric line height as a multiplier.
    values[name] =
      name === "lineHeight" || typeof inline[name] === "string" ? `${to}px` : to
  }
  const writes: PropWrite[] = []
  if (typeof className === "string" && classes.join("") !== className)
    writes.push({ path: ["className"], from: className, to: classes.join("") })
  if (Object.keys(values).length) {
    if (style == null) writes.push({ path: ["style"], from: style, to: values })
    else
      for (const [name, to] of Object.entries(values)) {
        if (inline[name] !== to)
          writes.push({ path: ["style", name], from: inline[name], to })
      }
  }
  return writes
}
