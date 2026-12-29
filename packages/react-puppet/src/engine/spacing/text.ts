import type { Space } from "./geometry.ts"

type Line = { left: number; right: number; top: number; bottom: number }

function center(line: Line) {
  return (line.top + line.bottom) / 2
}

// Measure text nodes individually. A range over the entire paragraph also
// returns element boxes for links, emphasis and other inline descendants.
function textLines(element: HTMLElement) {
  const range = document.createRange()
  const fragments: DOMRect[] = []
  function visit(parent: HTMLElement) {
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim()) {
        range.selectNodeContents(child)
        for (const rect of range.getClientRects()) {
          if (rect.width && rect.height) fragments.push(rect)
        }
      } else if (child instanceof HTMLElement) {
        const { display } = getComputedStyle(child)
        if (display === "inline" || display === "contents") visit(child)
      }
    }
  }
  visit(element)

  const lines: Line[] = []
  for (const rect of fragments.sort((a, b) => a.top - b.top)) {
    const last = lines.at(-1)
    // Adjacent styled runs can have slightly different font metrics.
    if (last && Math.abs(center(last) - center(rect)) < rect.height * 0.4) {
      last.left = Math.min(last.left, rect.left)
      last.right = Math.max(last.right, rect.right)
      last.bottom = Math.max(last.bottom, rect.bottom)
    } else {
      lines.push({
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
      })
    }
  }
  return lines
}

function lineHeight(style: CSSStyleDeclaration, lines: Line[]) {
  const value = parseFloat(style.lineHeight)
  if (Number.isFinite(value)) return value
  // "normal" stays a keyword in computed styles. Prefer the actual distance
  // between adjacent rows over a hard-coded font multiplier.
  if (lines.length > 1) return center(lines[1]) - center(lines[0])
  if (lines.length) return lines[0].bottom - lines[0].top
  return parseFloat(style.fontSize)
}

function lineBox(
  lines: Line[],
  index: number,
  height: number,
  fontSize: number
) {
  const line = lines[index]
  const half = Math.min(height, fontSize) / 2
  const top = center(line) - (index ? half : height / 2)
  const next = lines[index + 1]
  const bottom = next ? center(next) - half : center(line) + height / 2
  return new DOMRect(line.left, top, line.right - line.left, bottom - top)
}

export function inspectText(
  target: HTMLElement,
  point: { x: number; y: number }
): Space | null {
  if (target.closest("input, textarea, select, [contenteditable=true]"))
    return null
  let element = target
  while (
    element.parentElement &&
    ["inline", "contents"].includes(getComputedStyle(element).display)
  ) {
    element = element.parentElement
  }
  const style = getComputedStyle(element)
  if (style.writingMode !== "horizontal-tb") return null
  const lines = textLines(element)
  if (!lines.length) return null
  const initial = lineHeight(style, lines)
  const fontSize = parseFloat(style.fontSize)
  const textLine = lines.findIndex((line, index) => {
    if (point.x < line.left || point.x >= line.right) return false
    const rect = lineBox(lines, index, initial, fontSize)
    return point.y >= rect.top && point.y < rect.bottom
  })
  if (textLine < 0) return null
  return {
    kind: "Line height",
    axis: "y",
    sources: [{ element, property: "line-height", initial }],
    textLine,
    bounds: () => element.getBoundingClientRect(),
  }
}

export function measureText(
  element: HTMLElement,
  index: number,
  bounds: DOMRect
) {
  const lines = textLines(element)
  const style = getComputedStyle(element)
  const height = lineHeight(style, lines)
  const fontSize = parseFloat(style.fontSize)
  const active = Math.min(index, lines.length - 2)
  const bands: DOMRect[] = []
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1]
    const b = lines[i]
    const left = Math.max(a.left, b.left)
    const right = Math.min(a.right, b.right)
    // Range rectangles include font-specific ascent and descent. Show CSS
    // leading between the two em boxes, even when those rectangles overlap.
    const leading = Math.max(0, center(b) - center(a) - fontSize)
    bands.push(
      new DOMRect(
        left,
        center(a) + fontSize / 2,
        Math.max(0, right - left),
        leading
      )
    )
  }
  const rtl = style.direction === "rtl"
  const row = lines[Math.min(index, lines.length - 1)]
  const edge = rtl
    ? Math.max(...lines.map((l) => l.right))
    : Math.min(...lines.map((l) => l.left))
  const top =
    active >= 0
      ? center(lines[active])
      : row
        ? center(row) - height / 2
        : bounds.top
  if (lines.length === 1) {
    const line = lines[0]
    const half = Math.max(0, (height - fontSize) / 2)
    bands.push(new DOMRect(line.left, top, line.right - line.left, half))
    bands.push(
      new DOMRect(line.left, top + height - half, line.right - line.left, half)
    )
  }
  return {
    rect: row
      ? lineBox(lines, Math.min(index, lines.length - 1), height, fontSize)
      : null,
    height,
    fontSize,
    count: lines.length,
    bands,
    active,
    ruler: { left: rtl ? edge + 8 : edge - 12, top, height, rtl },
  }
}
