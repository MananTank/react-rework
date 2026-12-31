import { StateEffect, StateField } from "@codemirror/state"
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
} from "@codemirror/view"
import { type ComponentTag, componentTag } from "./jsx.ts"

const isMac = /Mac|iPhone|iPad/.test(navigator.platform)

/** Cmd on a Mac, where Ctrl+click is a right click, and Ctrl elsewhere. */
const isHeld = (event: MouseEvent | KeyboardEvent) =>
  isMac ? event.metaKey : event.ctrlKey

const setLink = StateEffect.define<ComponentTag | null>()

const link = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(links, { docChanged, effects }) {
    for (const effect of effects) {
      if (!effect.is(setLink)) continue
      if (!effect.value) return Decoration.none
      const { from, to } = effect.value
      return Decoration.set([
        Decoration.mark({ class: "cm-link" }).range(from, to),
      ])
    }
    return docChanged ? Decoration.none : links
  },
  provide: (field) => EditorView.decorations.from(field),
})

/** Cmd+click on a component's tag opens it. Only the ones it can are links. */
export function componentLinks<T>({
  find,
  onOpen,
}: {
  find: (name: string[]) => Promise<T | null>
  onOpen: (found: T) => void
}) {
  const plugin = ViewPlugin.define(
    (view) => {
      let pointer: { x: number; y: number } | null = null
      let hovered: ComponentTag | null = null

      const hover = async (isOn: boolean) => {
        const tag = isOn && pointer ? tagAt(view, pointer) : null
        if (tag?.from === hovered?.from && tag?.to === hovered?.to) return
        hovered = tag
        if (view.state.field(link).size > 0) {
          view.dispatch({ effects: setLink.of(null) })
        }
        const found = tag && (await find(tag.name))
        if (found && hovered === tag) {
          view.dispatch({ effects: setLink.of(tag) })
        }
      }

      // The key can go down while the focus is anywhere on the page.
      const onKey = (event: KeyboardEvent) => void hover(isHeld(event))
      const onBlur = () => void hover(false)
      window.addEventListener("keydown", onKey, { capture: true })
      window.addEventListener("keyup", onKey, { capture: true })
      window.addEventListener("blur", onBlur)

      return {
        point(event: MouseEvent | null) {
          pointer = event && { x: event.clientX, y: event.clientY }
          void hover(event !== null && isHeld(event))
        },
        update({ docChanged }: { docChanged: boolean }) {
          // The same spot can hold another name now.
          if (docChanged) hovered = null
        },
        destroy() {
          window.removeEventListener("keydown", onKey, { capture: true })
          window.removeEventListener("keyup", onKey, { capture: true })
          window.removeEventListener("blur", onBlur)
        },
      }
    },
    {
      eventHandlers: {
        mousemove(event) {
          this.point(event)
        },
        mouseleave() {
          this.point(null)
        },
        // Handled, so the cursor stays where it was.
        mousedown: (event, view) =>
          event.button === 0 && isHeld(event) && tagAt(view, event) !== null,
        click(event, view) {
          const tag = isHeld(event) ? tagAt(view, event) : null
          if (!tag) return
          void find(tag.name).then((found) => {
            if (found) onOpen(found)
          })
        },
      },
    }
  )
  return [link, plugin]
}

function tagAt(view: EditorView, { x, y }: { x: number; y: number }) {
  const at = view.posAndSideAtCoords({ x, y })
  const tag = at && componentTag(view.state, at.pos, at.assoc)
  if (!tag) return null
  // The closest position also stands for the empty space beside a line.
  const start = view.coordsAtPos(tag.from, 1)
  const end = view.coordsAtPos(tag.to, -1)
  return start && end && x >= start.left && x <= end.right ? tag : null
}
