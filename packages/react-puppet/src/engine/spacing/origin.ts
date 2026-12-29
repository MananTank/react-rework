import type { Source } from "./geometry.ts"

export type Origin = {
  label: string
  value: string
  detail: string
  auto: boolean
  utility?: boolean
  important?: boolean
}

// CSSOM expands shorthands, but keeps logical sides. Resolve them in the
// writing direction of the element whose physical edge we measured.
function properties(element: HTMLElement, property: string) {
  const { direction, writingMode } = getComputedStyle(element)
  const vertical = writingMode !== "horizontal-tb"
  if (property === "width" || property === "height") {
    return [
      property,
      (property === "height") === vertical ? "inline-size" : "block-size",
    ]
  }
  if (!/^(margin|padding)-/.test(property)) return [property]
  const [kind, side] = property.split("-")
  const inline = vertical ? ["top", "bottom"] : ["left", "right"]
  const block = vertical ? ["right", "left"] : ["top", "bottom"]
  if (direction === "rtl") inline.reverse()
  if (writingMode.endsWith("-lr")) block.reverse()
  const axis = inline.includes(side) ? "inline" : "block"
  const start = (axis === "inline" ? inline : block)[0]
  return [property, `${kind}-${axis}-${side === start ? "start" : "end"}`]
}

function declaration(style: CSSStyleDeclaration, names: string[]) {
  // A shorthand containing var() has empty longhand values until computed.
  const keys = Array.from(style).filter((name) => names.includes(name))
  const important = keys.filter((name) => style.getPropertyPriority(name))
  const name = (important.length ? important : keys).at(-1)
  if (!name) return
  const shorthand = name.endsWith("-gap")
    ? "gap"
    : name.slice(0, name.lastIndexOf("-"))
  const value =
    style.getPropertyValue(name) ||
    style.getPropertyValue(shorthand) ||
    style.getPropertyValue(name.split("-")[0])
  return { name, value, important: important.length > 0 }
}

type Rule = {
  selector: string
  style: CSSStyleDeclaration
  groups: string[]
  keys: string[]
}

function indexRules(sheets: CSSStyleSheet[]) {
  const rules: Rule[] = []
  function visit(list: CSSRuleList, groups: string[], parent?: string) {
    for (const rule of list) {
      if (rule instanceof CSSStyleRule) {
        let selector = rule.selectorText
        if (parent) {
          selector = selector.includes("&")
            ? selector.replaceAll("&", `:is(${parent})`)
            : `:is(${parent}) ${selector}`
        }
        const keys = Array.from(rule.style).filter((name) =>
          /^(margin-|padding-|row-gap|column-gap|line-height|(min-)?(height|width)|inline-size|block-size|flex-basis|flex-grow|justify-content|align-content|align-items|justify-items)/.test(
            name
          )
        )
        if (keys.length)
          rules.push({ selector, style: rule.style, groups, keys })
        if (rule.cssRules?.length) visit(rule.cssRules, groups, selector)
      } else if (rule instanceof CSSGroupingRule) {
        const header =
          rule instanceof CSSLayerBlockRule
            ? `@layer ${rule.name}`
            : rule.cssText.split("{", 1)[0]
        visit(rule.cssRules, [...groups, header], parent)
      } else if (rule instanceof CSSImportRule && rule.styleSheet) {
        visitSheet(rule.styleSheet, groups)
      }
    }
  }
  function visitSheet(sheet: CSSStyleSheet, groups: string[]) {
    if (sheet.disabled) return
    try {
      const media = sheet.media.mediaText
      visit(sheet.cssRules, media ? [...groups, `@media ${media}`] : groups)
    } catch (error) {
      // Cross-origin stylesheets can affect layout without exposing rules.
      if (!(error instanceof DOMException && error.name === "SecurityError"))
        throw error
    }
  }
  for (const sheet of sheets) visitSheet(sheet, [])
  return rules
}

function describe(
  selector: string,
  decl: NonNullable<ReturnType<typeof declaration>>,
  element: HTMLElement
): Origin {
  const { name, value, important } = decl
  const rule = {
    detail: `${selector} { ${name}: ${value}${important ? " !important" : ""}; }`,
    auto: value === "auto",
    important,
  }
  const readable = selector.replace(/\.[\w-]+-module__[\w-]+?__/g, ".")
  if (readable !== selector) return { label: readable, value, ...rule }
  // Recover the original unescaped utility, including responsive variants
  // and bracket values, from the element rather than inferring it from px.
  // Tailwind space-x/y utilities set margins on the container's children.
  if (element.parentElement && selector.includes("space-")) {
    for (const token of element.parentElement.classList) {
      if (selector.includes("." + CSS.escape(token) + " >"))
        return { label: token, value: "", ...rule }
    }
  }
  for (const token of element.classList) {
    const css = "." + CSS.escape(token)
    if (
      selector === css ||
      selector.startsWith(css + ":") ||
      selector.split(", ").includes(css)
    ) {
      return { label: token, value: "", ...rule }
    }
  }
  return { label: selector, value, ...rule }
}

export function createOriginLookup() {
  let sheets: CSSStyleSheet[] = []
  let rules: Rule[] = []
  const marker = "--spacing-inspector-rule"
  function lookup(source: Source): Origin | undefined {
    const active = [
      ...document.styleSheets,
      ...document.adoptedStyleSheets,
    ].filter((sheet) => !sheet.disabled)
    if (
      active.length !== sheets.length ||
      active.some((sheet, i) => sheet !== sheets[i])
    ) {
      sheets = active
      rules = indexRules(active)
    }
    const { element, property, distribution, freezeFlex } = source
    const original =
      distribution ??
      (freezeFlex
        ? parseFloat(getComputedStyle(element).flexGrow) > 0
          ? "flex-grow"
          : "flex-basis"
        : property)
    const names = properties(element, original)
    const inline = declaration(element.style, names)
    const candidates = []
    const css = []
    for (const { selector, style, groups, keys } of rules) {
      if (!names.some((name) => keys.includes(name))) continue
      if (!element.matches(selector)) continue
      const decl = declaration(style, names)
      if (!decl || (inline && (inline.important || !decl.important))) continue
      const id = candidates.push({ selector, decl, groups })
      let rule = `${selector}{${marker}:${id}${decl.important ? "!important" : ""}}`
      for (let i = groups.length - 1; i >= 0; i--)
        rule = `${groups[i]}{${rule}}`
      css.push(rule)
    }

    // Let the browser decide specificity, layer order and conditional rules.
    // Only replay an inert custom property. Never modify the author's sheets.
    if (css.length) {
      const probe = new CSSStyleSheet()
      probe.replaceSync(css.join("\n"))
      document.adoptedStyleSheets.push(probe)
      try {
        const index =
          Number(getComputedStyle(element).getPropertyValue(marker)) - 1
        const winner = candidates[index]
        if (winner) {
          const origin = describe(winner.selector, winner.decl, element)
          if (
            winner.groups.includes("@layer utilities") &&
            Array.from(element.classList).includes(origin.label)
          ) {
            origin.utility = true
          }
          return origin
        }
      } finally {
        document.adoptedStyleSheets.pop()
      }
    }
    if (inline) return describe("Inline style", inline, element)
  }
  return (source: Source): Origin | undefined => {
    const own = lookup(source)
    if (source.centeredBy) {
      const alignment = lookup({ ...source, property: source.centeredBy })
      if (!own) return alignment
      if (alignment && !own.value) return { ...own, value: alignment.label }
    }
    if (source.property !== "line-height" || (own && own.value !== "inherit"))
      return own
    // The edit stays local to the text block even when the rule is inherited.
    for (
      let parent = source.element.parentElement;
      parent;
      parent = parent.parentElement
    ) {
      const origin = lookup({ ...source, element: parent })
      if (origin && origin.value !== "inherit")
        return {
          ...origin,
          value: `from ${parent.localName}`,
          utility: false,
          important: false,
        }
    }
    return own
  }
}
