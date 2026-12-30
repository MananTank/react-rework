import type { Origin } from "./origin.ts"

// Hit-test the rendered boxes first. CSS only tells us which controls to
// offer. It can't tell us the distance between two collapsed margins.
type Axis = "x" | "y"
type Side = "left" | "right" | "top" | "bottom"
const axes = {
  x: { start: "left", end: "right", size: "width", gap: "column-gap" },
  y: { start: "top", end: "bottom", size: "height", gap: "row-gap" },
} as const
const directions = ["y", "x"] as const
type Alignment =
  | "justify-content"
  | "align-items"
  | "justify-items"
  | "align-content"

type Property =
  | `margin-${Side}`
  | `padding-${Side}`
  | "column-gap"
  | "row-gap"
  | "height"
  | "width"
  | "min-height"
  | "min-width"
  | Alignment
  | "flex-basis"

export type Source = {
  element: HTMLElement
  /** Mounted elements reached by one source edit, including this element. */
  instances?: HTMLElement[]
  property: Property
  initial: number
  origin?: Origin
  autoMargin?: boolean
  freezeFlex?: boolean
  centeredBy?: Alignment
  distribution?: "justify-content" | "align-content"
}

export type Space = {
  kind: string
  axis: Axis
  sources: Source[]
  bounds: () => DOMRect
  gapIndex?: number
  /** The source under the pointer when several contribute to one space. */
  owner?: HTMLElement
  hint?: string
}

export type Reading = ReturnType<typeof measure> & { animate?: boolean }

type Point = { x: number; y: number }

function pixels(element: HTMLElement, property: string) {
  const style = getComputedStyle(element)
  const value = style.getPropertyValue(property)
  if (value.endsWith("%") && property.endsWith("-gap")) {
    const size =
      property === "column-gap"
        ? element.clientWidth -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight)
        : element.clientHeight -
          parseFloat(style.paddingTop) -
          parseFloat(style.paddingBottom)
    return (parseFloat(value) / 100) * size
  }
  return parseFloat(value) || 0
}

function source(element: HTMLElement, property: Property): Source {
  return { element, property, initial: pixels(element, property) }
}

export function measure(space: Space) {
  let rect = space.bounds()
  let hint = space.hint
  const { start, end, size: dimension } = axes[space.axis]
  // The pinned pair may stop sharing a flex line once an auto margin
  // becomes fixed. Keep the highlight attached to the margin itself.
  if (!rect[space.axis === "x" ? "height" : "width"]) {
    const margin = space.sources.find((source) => source.autoMargin)
    if (margin) {
      const box = margin.element.getBoundingClientRect()
      const length = pixels(margin.element, margin.property)
      rect =
        margin.property === `margin-${start}`
          ? strip(space.axis, box[start] - length, box[start], box)
          : strip(space.axis, box[end], box[end] + length, box)
      hint =
        "The items wrapped onto separate lines. Only the margin is highlighted."
    }
  }
  const size = rect[dimension]
  const values = space.sources.map(({ element, property }) =>
    pixels(element, property)
  )
  const { element, distribution } = space.sources[0]
  if (distribution) {
    const alignment = getComputedStyle(element).getPropertyValue(distribution)
    if (alignment.startsWith("space-")) {
      values[0] = size - values.slice(1).reduce((a, b) => a + b, 0)
      hint = `${distribution} uses ${alignment}. Adjusting the slider sets a fixed gap.`
    }
  }
  const highlights = gapHighlights(space, rect, values[0])
  if (space.sources[0].centeredBy && size > 0) {
    const content = contentBox(element)
    const sum = content[start] + content[end]
    highlights.related.push(
      strip(space.axis, sum - rect[end], sum - rect[start], rect)
    )
  }
  for (const source of space.sources) {
    for (const peer of source.instances ?? []) {
      if (peer === source.element || !peer.isConnected) continue
      for (const rect of instanceRects(source, peer, space.axis)) {
        if (
          rect.width &&
          rect.height &&
          rect.bottom > 0 &&
          rect.right > 0 &&
          rect.left < innerWidth &&
          rect.top < innerHeight
        )
          highlights.related.push(rect)
      }
    }
  }
  return {
    space,
    values,
    size: space.gapIndex === undefined ? size : values[0],
    hint,
    ...highlights,
  }
}

function strip(axis: Axis, start: number, end: number, cross: DOMRect) {
  const length = Math.max(0, end - start)
  return axis === "y"
    ? new DOMRect(cross.left, start, cross.width, length)
    : new DOMRect(start, cross.top, length, cross.height)
}

export function contains(rect: DOMRect, point: Point) {
  return (
    point.x >= rect.left &&
    point.x < rect.right &&
    point.y >= rect.top &&
    point.y < rect.bottom
  )
}

function edgeRect(
  element: HTMLElement,
  axis: Axis,
  side: Side,
  kind: "margin" | "padding"
) {
  const box = element.getBoundingClientRect()
  const sign = side === axes[axis].start ? 1 : -1
  const border =
    kind === "padding" ? pixels(element, `border-${side}-width`) : 0
  const from = box[side] + sign * border
  const to =
    from +
    sign * (kind === "margin" ? -1 : 1) * pixels(element, `${kind}-${side}`)
  return strip(axis, Math.min(from, to), Math.max(from, to), box)
}

function edge(
  element: HTMLElement,
  point: Point,
  kind: "margin" | "padding"
): Space | null {
  for (const axis of directions) {
    const { start, end } = axes[axis]
    for (const side of [start, end]) {
      const control = source(element, `${kind}-${side}`)
      if (control.initial <= 0) continue
      const bounds = () => edgeRect(element, axis, side, kind)
      if (contains(bounds(), point)) {
        return {
          kind: kind === "padding" ? "Padding" : "Margin",
          axis,
          sources: [control],
          bounds,
        }
      }
    }
  }
  return null
}

function spacer(element: HTMLElement): Space | null {
  if (
    !element.matches("div:empty, span:empty, section:empty") ||
    !element.parentElement
  )
    return null
  const style = getComputedStyle(element)
  if (
    style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
    style.backgroundImage !== "none" ||
    element.tabIndex >= 0 ||
    getComputedStyle(element, "::before").content !== "none" ||
    getComputedStyle(element, "::after").content !== "none"
  )
    return null

  const container = element.parentElement
  const parent = getComputedStyle(container)
  const flex = parent.display.includes("flex")
  const rect = element.getBoundingClientRect()
  const horizontal = flex
    ? parent.flexDirection.startsWith("row")
    : rect.width > 0 && rect.width < rect.height
  const axis = horizontal ? "x" : "y"
  const flexible =
    flex && (parseFloat(style.flexGrow) > 0 || style.flexBasis.endsWith("%"))
  const basis = flex && style.flexBasis.endsWith("px") && !flexible
  const control = source(element, basis ? "flex-basis" : axes[axis].size)
  control.freezeFlex = flexible
  return {
    kind: "Spacer",
    axis,
    sources: [control],
    bounds() {
      const box = element.getBoundingClientRect()
      if (box.width && box.height) return box
      const { start, end } = axes[axis]
      return strip(axis, box[start], box[end], contentBox(container))
    },
  }
}

// SVGs and anonymous text items participate in flex and grid layout too.
// Only HTML elements can own the inspector's editable margins and spacers.
type Box = {
  element: HTMLElement | null
  rect: DOMRect
  bounds: () => DOMRect
}

function textBounds(node: Node, container: HTMLElement) {
  const range = document.createRange()
  range.selectNodeContents(node)
  const rect = range.getBoundingClientRect()
  // A text item in a flex or grid button includes its full line box.
  const height = parseFloat(getComputedStyle(container).lineHeight)
  if (!height || !rect.width || range.getClientRects().length !== 1) return rect
  return new DOMRect(
    rect.x,
    rect.y + (rect.height - height) / 2,
    rect.width,
    height
  )
}

function flowChildren(container: HTMLElement): Box[] {
  const boxes: Box[] = []
  const layout = /flex|grid/.test(getComputedStyle(container).display)
  for (const element of container.childNodes) {
    if (
      element.nodeType === Node.TEXT_NODE &&
      layout &&
      element.textContent?.trim()
    ) {
      const bounds = () => textBounds(element, container)
      const rect = bounds()
      if (rect.width && rect.height) boxes.push({ element: null, rect, bounds })
      continue
    }
    if (!(element instanceof HTMLElement || element instanceof SVGSVGElement))
      continue
    const style = getComputedStyle(element)
    if (style.position === "absolute" || style.position === "fixed") continue
    if (style.display === "contents" && element instanceof HTMLElement) {
      boxes.push(...flowChildren(element))
      continue
    }
    const bounds = () => element.getBoundingClientRect()
    const rect = bounds()
    if (rect.width || rect.height)
      boxes.push({
        element: element instanceof HTMLElement ? element : null,
        rect,
        bounds,
      })
  }
  return boxes
}

// A block's first or last child can transfer its margin through the
// parent. Follow coincident edges, stopping at a new formatting context.
function margins(box: Box, side: Side, collapse: boolean): Source[] {
  const { element, rect } = box
  if (!element) return []
  const margin = source(element, `margin-${side}`)
  const result = margin.initial ? [margin] : []
  if (!collapse || !element.childElementCount) return result
  const style = getComputedStyle(element)
  if (style.display !== "block" || style.overflow !== "visible") return result
  const children = flowChildren(element)
  const child = side === "top" ? children[0] : children.at(-1)
  if (child && child.rect[side] === rect[side]) {
    result.push(...margins(child, side, true))
  }
  return result
}

function contentBox(element: HTMLElement) {
  const box = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  const left = parseFloat(style.paddingLeft)
  const top = parseFloat(style.paddingTop)
  return new DOMRect(
    box.left + element.clientLeft + left,
    box.top + element.clientTop + top,
    element.clientWidth - left - parseFloat(style.paddingRight),
    element.clientHeight - top - parseFloat(style.paddingBottom)
  )
}

// Project items into visual order. Overlapping projections form one flex
// line, even when the items have different heights or use reverse order.
function lines(boxes: Box[], axis: Axis) {
  const { start, end } = axes[axis]
  const groups: { from: number; to: number; items: Box[] }[] = []
  for (const box of boxes.sort((a, b) => a.rect[start] - b.rect[start])) {
    const last = groups.at(-1)
    if (!last || box.rect[start] >= last.to) {
      groups.push({ from: box.rect[start], to: box.rect[end], items: [box] })
    } else {
      last.to = Math.max(last.to, box.rect[end])
      last.items.push(box)
    }
  }
  return groups
}

function flexGaps(
  style: CSSStyleDeclaration,
  boxes: Box[],
  axis: Axis,
  content: DOMRect
) {
  const main = style.flexDirection.startsWith("row") ? "x" : "y"
  const cross = main === "x" ? "y" : "x"
  const { start, end } = axes[main]
  const gaps: DOMRect[] = []
  const wrapped = style.flexWrap !== "nowrap"
  const rows = wrapped
    ? lines(boxes, cross)
    : [{ from: 0, to: 0, items: boxes }]
  for (const [i, row] of rows.entries()) {
    if (axis !== main) {
      if (i) gaps.push(strip(axis, rows[i - 1].to, row.from, content))
      continue
    }
    const span = wrapped ? strip(cross, row.from, row.to, content) : content
    const items = row.items.sort((a, b) => a.rect[start] - b.rect[start])
    for (let j = 1; j < items.length; j++) {
      const a = items[j - 1]
      const b = items[j]
      // Margins belong to the individual items, not the shared gap.
      const from =
        a.rect[end] +
        (a.element ? Math.max(0, pixels(a.element, `margin-${end}`)) : 0)
      const to =
        b.rect[start] -
        (b.element ? Math.max(0, pixels(b.element, `margin-${start}`)) : 0)
      gaps.push(strip(axis, from, to, span))
    }
  }
  return gaps
}

function gridGaps(
  container: HTMLElement,
  boxes: Box[],
  axis: Axis,
  content: DOMRect,
  gap: number
) {
  const style = getComputedStyle(container)
  const { start, end } = axes[axis]
  const cross = axis === "x" ? "y" : "x"
  const lane = axes[cross]
  // Computed grid templates expose resolved track sizes, including empty tracks.
  const template =
    axis === "x" ? style.gridTemplateColumns : style.gridTemplateRows
  const tracks = (
    template.replace(/\[.*?\]/g, "").match(/[\d.]+px/g) ?? []
  ).map(parseFloat)
  if (axis === "x" && style.direction === "rtl") tracks.reverse()
  const gaps: DOMRect[] = []
  const alignment = axis === "x" ? style.justifyContent : style.alignContent
  const free =
    content[axes[axis].size] -
    tracks.reduce((a, b) => a + b, 0) -
    gap * (tracks.length - 1)
  let cursor =
    content[start] - (axis === "x" ? container.scrollLeft : container.scrollTop)
  if (alignment === "center") cursor += free / 2
  else if (alignment.endsWith("end")) cursor += free
  for (const track of tracks.slice(0, -1)) {
    cursor += track
    // A spanning tile interrupts the gutter. Draw only the exposed segments.
    let from = content[lane.start]
    const blockers = boxes
      .filter(
        ({ rect }) =>
          rect[start] < cursor + gap / 2 && rect[end] > cursor + gap / 2
      )
      .sort((a, b) => a.rect[lane.start] - b.rect[lane.start])
    const add = (to: number) => {
      if (to > from)
        gaps.push(
          strip(axis, cursor, cursor + gap, strip(cross, from, to, content))
        )
    }
    for (const { rect } of blockers) {
      add(rect[lane.start])
      from = Math.max(from, rect[lane.end])
    }
    add(content[lane.end])
    cursor += gap
  }
  return gaps
}

function layoutGaps(
  container: HTMLElement,
  axis: Axis,
  gap: number,
  boxes = flowChildren(container)
) {
  const style = getComputedStyle(container)
  const content = contentBox(container)
  return style.display.includes("grid")
    ? gridGaps(container, boxes, axis, content, gap)
    : flexGaps(style, boxes, axis, content)
}

// Each instance has its own layout. In particular a flex row can wrap
// differently, and an auto margin or a spacer can have a different length.
function instanceRects(
  source: Source,
  element: HTMLElement,
  axis: Axis
): DOMRect[] {
  const { property, distribution, centeredBy } = source
  const { gap, start, end } = axes[axis]
  if (property.startsWith("margin-") || property.startsWith("padding-")) {
    const kind = property.startsWith("margin-") ? "margin" : "padding"
    return [
      edgeRect(element, axis, property.endsWith(start) ? start : end, kind),
    ]
  }
  if (property === gap) {
    const box = element.getBoundingClientRect()
    if (
      box.bottom <= 0 ||
      box.right <= 0 ||
      box.top >= innerHeight ||
      box.left >= innerWidth
    )
      return []
    const peer = { ...source, element, instances: undefined }
    const value =
      distribution &&
      getComputedStyle(element)
        .getPropertyValue(distribution)
        .startsWith("space-")
        ? source.initial
        : pixels(element, gap)
    return gapHighlights({ axis, sources: [peer] }, null, value).related
  }
  if (centeredBy) {
    const box = contentBox(element)
    const point = { x: box.left + box.width / 2, y: box.top + box.height / 2 }
    point[axis] = box[start]
    const match = centered(element, flowChildren(element), point)
    if (!match || match.axis !== axis) return []
    const { rect, related } = measure(match)
    return rect ? [rect, ...related] : related
  }
  const empty = spacer(element)
  return empty ? [empty.bounds()] : []
}

function gapHighlights(
  space: Pick<Space, "sources" | "axis" | "gapIndex">,
  active: DOMRect | null,
  gap: number
) {
  const { element, property } = space.sources[0]
  const { axis } = space
  const related: DOMRect[] = []
  if (property !== axes[axis].gap) return { rect: active, related }
  const style = getComputedStyle(element)
  const gaps = layoutGaps(element, axis, gap)
  const selected = space.gapIndex === undefined ? active : gaps[space.gapIndex]
  // Pinned gaps can scroll out of the container while others are still visible.
  const clip = element.getBoundingClientRect()
  const left = style.overflowX === "visible" ? 0 : Math.max(0, clip.left)
  const right =
    style.overflowX === "visible"
      ? innerWidth
      : Math.min(innerWidth, clip.right)
  const top = style.overflowY === "visible" ? 0 : Math.max(0, clip.top)
  const bottom =
    style.overflowY === "visible"
      ? innerHeight
      : Math.min(innerHeight, clip.bottom)
  function visible(rect: DOMRect) {
    const x = Math.max(left, rect.left)
    const y = Math.max(top, rect.top)
    const width = Math.min(right, rect.right) - x
    const height = Math.min(bottom, rect.bottom) - y
    if (width < 0 || height < 0) return null
    return new DOMRect(x, y, width, height)
  }
  for (const rect of gaps) {
    if (
      selected &&
      rect.left < selected.right &&
      rect.right > selected.left &&
      rect.top < selected.bottom &&
      rect.bottom > selected.top
    )
      continue
    const other = visible(rect)
    if (other?.width && other.height) related.push(other)
  }
  return { rect: selected ? visible(selected) : null, related }
}

// Project the pointer onto each axis. Use visual order even in a reversed
// flex row or reordered grid. At a gutter intersection use the nearest lane.
function between(
  container: HTMLElement,
  boxes: Box[],
  point: Point,
  axis: Axis
): Space | null {
  const { start, end, gap } = axes[axis]
  const cross = axis === "y" ? "x" : "y"
  const lane = axes[cross]
  const style = getComputedStyle(container)
  const flex = style.display.includes("flex")
  const layout = flex ? "Flex" : style.display.includes("grid") ? "Grid" : null
  const flexMain =
    flex && style.flexDirection.startsWith("row") === (axis === "x")
  if (flex && !flexMain && style.flexWrap === "nowrap") return null
  const singleLine = flexMain && style.flexWrap === "nowrap"

  let before: Box | undefined
  let after: Box | undefined
  let nearest = Infinity
  for (const box of boxes) {
    const { rect } = box
    // Shorter flex items still bound the same gap above their visible edge.
    if (singleLine && rect[start] <= point[axis] && rect[end] > point[axis])
      return null
    const offset = singleLine
      ? 0
      : Math.max(
          0,
          rect[lane.start] - point[cross],
          point[cross] - rect[lane.end]
        )
    if (offset > 0 && !layout) continue
    if (offset > nearest) continue
    if (offset < nearest) {
      nearest = offset
      before = after = undefined
    }
    if (rect[end] <= point[axis] && (!before || rect[end] > before.rect[end]))
      before = box
    if (
      rect[start] > point[axis] &&
      (!after || rect[start] < after.rect[start])
    )
      after = box
  }
  if (!before || !after) return null
  const distance = after.rect[start] - before.rect[end]
  const canCollapse = !layout && axis === "y"
  const sources = [
    ...margins(before, end, canCollapse),
    ...margins(after, start, canCollapse),
  ]
  const collapsed =
    canCollapse &&
    sources.length > 1 &&
    Math.abs(distance - Math.max(...sources.map((m) => m.initial))) < 0.5
  let kind = collapsed
    ? "Collapsed margins"
    : sources.length > 1
      ? "Margins"
      : "Margin"
  let fullSpan = false
  let gapIndex: number | undefined
  if (layout) {
    const gutter = source(container, gap)
    const free = distance - sources.reduce((sum, m) => sum + m.initial, 0)
    const distribution = (flex ? flexMain : axis === "x")
      ? "justify-content"
      : "align-content"
    if (
      free > gutter.initial + 0.5 &&
      style.getPropertyValue(distribution).startsWith("space-")
    ) {
      gutter.distribution = distribution
      gutter.initial = free
    }
    if (gutter.initial > 0) {
      kind = `${layout} gap${sources.length ? " + margin" : ""}`
      if (!sources.length && !singleLine) {
        // A pair of items can straddle an empty track or wrap onto separate
        // lines as we edit. Follow the gutter in visual order in those layouts.
        const gaps = layoutGaps(container, axis, gutter.initial, boxes)
        gapIndex = gaps.findIndex((rect) => contains(rect, point))
        if (gapIndex < 0) return null
      }
      fullSpan = !sources.length && singleLine
      sources.unshift(gutter)
    }
  }
  if (!sources.length || (nearest > 0 && gapIndex === undefined)) return null
  // Prefer the winning collapsed margin. Otherwise use the item at the
  // pointer's edge, falling back to the container in the shared gutter.
  const owner = collapsed
    ? sources.reduce((a, b) => (a.initial >= b.initial ? a : b))
    : sources.find(
        ({ property, initial }) =>
          (property === `margin-${end}` &&
            point[axis] < before.rect[end] + initial) ||
          (property === `margin-${start}` &&
            point[axis] >= after.rect[start] - initial)
      )
  const a = before.bounds
  const b = after.bounds
  return {
    kind,
    axis,
    sources,
    owner: owner?.element,
    gapIndex,
    hint: collapsed ? "The larger margin sets the gap." : undefined,
    bounds() {
      const first = a()
      const last = b()
      const span = fullSpan
        ? contentBox(container)
        : strip(
            cross,
            Math.max(first[lane.start], last[lane.start]),
            Math.min(first[lane.end], last[lane.end]),
            first
          )
      return strip(axis, first[end], last[start], span)
    },
  }
}

function centerProperty(
  style: CSSStyleDeclaration,
  axis: Axis
): Alignment | undefined {
  if (style.display.includes("flex")) {
    const main = style.flexDirection.startsWith("row") === (axis === "x")
    const property = main ? "justify-content" : "align-items"
    if (style.getPropertyValue(property) === "center") return property
  } else if (style.display.includes("grid")) {
    const items = axis === "x" ? "justify-items" : "align-items"
    const content = axis === "x" ? "justify-content" : "align-content"
    if (style.getPropertyValue(items) === "center") return items
    if (style.getPropertyValue(content) === "center") return content
  }
}

// An icon can have space on all four sides even when padding is zero.
// Measure from the content box to the centered group, excluding real padding.
function centered(
  element: HTMLElement,
  boxes: Box[],
  point: Point
): Space | null {
  if (!boxes.length) return null
  const style = getComputedStyle(element)
  const flex = style.display.includes("flex")
  if (!flex && !style.display.includes("grid")) return null
  const content = contentBox(element)
  let nearest = Infinity
  let match: Space | null = null
  for (const axis of directions) {
    const align = centerProperty(style, axis)
    if (!align) continue
    const { start, end, size } = axes[axis]
    const cross = axis === "x" ? "y" : "x"
    const lane = axes[cross]
    // A centered icon and its label can have different heights.
    const item =
      flex && align === "align-items" && boxes.length > 1
        ? boxes.find(
            ({ rect }) =>
              rect[lane.start] <= point[cross] && point[cross] < rect[lane.end]
          )
        : undefined
    const group = item ? [item] : boxes
    const first = Math.min(...group.map(({ rect }) => rect[start]))
    const last = Math.max(...group.map(({ rect }) => rect[end]))
    const leading = first - content[start]
    const trailing = content[end] - last
    if (Math.min(leading, trailing) < 0.5 || Math.abs(leading - trailing) > 1)
      continue
    if (point[axis] >= first && point[axis] < last) continue
    const before = point[axis] <= (first + last) / 2
    const distance = before
      ? point[axis] - content[start]
      : content[end] - point[axis]
    if (distance < 0 || distance >= nearest) continue
    nearest = distance
    const minimum = `min-${size}` as const
    const control = source(
      element,
      pixels(element, minimum) === pixels(element, size) ? minimum : size
    )
    control.centeredBy = align
    match = {
      kind: flex ? "Flex centering" : "Grid centering",
      axis,
      sources: [control],
      hint: `Changing the ${size} adjusts both sides of the centered content.`,
      bounds() {
        const box = contentBox(element)
        const rects = group.map((child) => child.bounds())
        const length =
          Math.max(...rects.map((r) => r[end])) -
          Math.min(...rects.map((r) => r[start]))
        const inset = (box[size] - length) / 2
        const span = item ? rects[0] : box
        return before
          ? strip(axis, box[start], box[start] + inset, span)
          : strip(axis, box[end] - inset, box[end], span)
      },
    }
  }
  return match
}

export function inspect(element: HTMLElement, point: Point): Space | null {
  const padding = edge(element, point, "padding")
  if (padding) return padding
  if (!element.children.length) {
    const empty = spacer(element)
    if (empty) return empty
    if (!/flex|grid/.test(getComputedStyle(element).display)) return null
  }
  const boxes = flowChildren(element)
  // A spacer can opt out of pointer events or have zero cross-axis size.
  for (const { element: child, rect } of boxes) {
    if (!child) continue
    if (rect.width && rect.height && !contains(rect, point)) continue
    const space = spacer(child)
    if (space && contains(space.bounds(), point)) return space
  }
  for (const axis of directions) {
    const space = between(element, boxes, point, axis)
    if (space) return space
  }
  // A margin at the outer edge has no sibling on the other side.
  for (const { element: child, rect } of boxes) {
    if (!child) continue
    if (
      (point.x < rect.left || point.x >= rect.right) &&
      (point.y < rect.top || point.y >= rect.bottom)
    )
      continue
    const margin = edge(child, point, "margin")
    if (margin) return margin
  }
  return centered(element, boxes, point)
}
