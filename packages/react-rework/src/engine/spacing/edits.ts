import type { ChangeOf } from "../overrides.ts"
import type { Source } from "./geometry.ts"

function selector(element: HTMLElement): string {
  if (element.id) return `#${CSS.escape(element.id)}`
  const tag = element.localName
  const parent = element.parentElement
  if (!parent || tag === "body") return tag
  const siblings = Array.from(parent.children).filter(
    (child) => child.localName === tag
  )
  const index =
    siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(element) + 1})` : ""
  return `${selector(parent)} > ${tag}${index}`
}

type Original = { value: string; priority: string; source: Source }

// Record only properties we touch, so resetting won't undo unrelated inline
// style changes made by the app while the inspector is open.
class Edits {
  private originals = new Map<HTMLElement, Map<string, Original>>()
  // A flex spacer can need four declarations, but it's one undoable change.
  private changes = new Map<Source, ChangeOf<"spacing">>()
  private nextId = 0

  list() {
    for (const source of this.changes.keys()) {
      if (!source.element.isConnected) {
        const survivor = source.instances?.find((peer) => peer.isConnected)
        if (survivor) source.element = survivor
        else this.restore(source)
      }
    }
    return [...this.changes.values()]
  }

  /** Carry the current slider value over when React adds or removes a row. */
  regroup({ element, property, instances }: Source) {
    const source = this.originals.get(element)?.get(property)?.source
    const change = source && this.changes.get(source)
    if (!source || !change) return
    const before = source.instances ?? [source.element]
    const next = instances ?? [element]
    if (
      before.length === next.length &&
      before.every((peer, i) => peer === next[i])
    )
      return
    this.restore(source)
    this.apply({ ...source, element, instances }, change.to)
  }

  has({ element, property }: Source) {
    return this.originals.get(element)?.has(property) ?? false
  }

  // Keep the automatic sizing rule available even after the preview has
  // replaced it with pixels and the user inspects the same space again.
  resolve(
    source: Source,
    lookup: (source: Source) => Source["origin"]
  ): Source {
    const { element, property } = source
    const saved = this.originals.get(element)?.get(property)
    if (saved) return { ...saved.source, element }
    const origin = lookup(source)
    const autoMargin =
      property.startsWith("margin-") &&
      (origin?.auto ||
        element.computedStyleMap?.().get(property)?.toString() === "auto")
    return { ...source, origin, autoMargin }
  }

  apply(target: Source, value: number) {
    // Re-selecting a different instance edits the same undoable change.
    const source =
      this.originals.get(target.element)?.get(target.property)?.source ?? target
    const { element, property, freezeFlex, distribution } = source
    if (
      value === source.initial &&
      !source.autoMargin &&
      !freezeFlex &&
      !distribution
    )
      return this.restore(source)
    for (const instance of source.instances ?? [element]) {
      if (instance.isConnected) this.preview(instance, source, value)
    }
    this.changes.set(source, {
      kind: "spacing",
      source,
      id: this.changes.get(source)?.id ?? `spacing-${this.nextId++}`,
      component: element.localName,
      label: property,
      from: source.initial,
      to: value,
      undo: () => this.restore(source),
    })
  }

  private preview(element: HTMLElement, source: Source, value: number) {
    const { property, freezeFlex, distribution } = source
    let originals = this.originals.get(element)
    if (!originals) {
      originals = new Map()
      this.originals.set(element, originals)
    }
    const set = (name: string, next: string) => {
      if (!originals.has(name)) {
        originals.set(name, {
          source,
          value: element.style.getPropertyValue(name),
          priority: element.style.getPropertyPriority(name),
        })
      }
      element.style.setProperty(name, next, "important")
    }
    if (distribution) set(distribution, "start")
    if (freezeFlex) {
      // The slider sets the used size, even when the row is short of space.
      set("flex-grow", "0")
      set("flex-shrink", "0")
      set("flex-basis", "auto")
    }
    set(property, `${value}px`)
  }

  settle(change: ChangeOf<"spacing">) {
    // The slider can move again while the file server is working.
    if (this.changes.get(change.source) === change) this.restore(change.source)
  }

  restore({ element, property }: Source) {
    const source = this.originals.get(element)?.get(property)?.source
    if (!source) return
    this.changes.delete(source)
    for (const instance of source.instances ?? [element]) {
      const properties = this.originals.get(instance)
      if (!properties) continue
      for (const [name, original] of properties) {
        if (original.source !== source) continue
        // Fast Refresh may already have replaced our preview with the saved value.
        if (instance.style.getPropertyPriority(name) === "important")
          instance.style.setProperty(name, original.value, original.priority)
        properties.delete(name)
      }
      if (!properties.size) this.originals.delete(instance)
    }
  }

  reset() {
    for (const source of this.changes.keys()) this.restore(source)
  }

  css() {
    return Array.from(this.originals, ([element, properties]) => {
      const declarations = Array.from(
        properties.keys(),
        (name) =>
          `  ${name}: ${element.style.getPropertyValue(name)} !important;`
      )
      return `${selector(element)} {\n${declarations.join("\n")}\n}`
    }).join("\n\n")
  }
}

export const spacingEdits = new Edits()
