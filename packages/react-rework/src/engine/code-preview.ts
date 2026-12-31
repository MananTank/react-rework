import type { Language } from "@codemirror/language"
import {
  ChangeSet,
  RangeSet,
  StateEffect,
  StateField,
  type Text,
} from "@codemirror/state"
import {
  Decoration,
  type DecorationSet,
  EditorView,
  GutterMarker,
  gutterLineClass,
  WidgetType,
} from "@codemirror/view"
import { type Highlighter, highlightTree } from "@lezer/highlight"
import type { TextEdit } from "../server/protocol.ts"

const NEW_CODE = "cm-new-code"

type Piece = { text: string; className: string }

/** New code in place of what's there. The text itself stays as it is. */
class NewCode extends WidgetType {
  private readonly pieces: Piece[]

  constructor(pieces: Piece[]) {
    super()
    this.pieces = pieces
  }

  eq({ pieces }: NewCode) {
    return (
      pieces.length === this.pieces.length &&
      pieces.every(
        ({ text, className }, i) =>
          text === this.pieces[i].text && className === this.pieces[i].className
      )
    )
  }

  toDOM() {
    const code = document.createElement("span")
    code.className = NEW_CODE
    for (const { text, className } of this.pieces) {
      const piece = document.createElement("span")
      piece.className = className
      piece.textContent = text
      code.append(piece)
    }
    return code
  }

  // A click still puts the cursor next to it.
  ignoreEvent() {
    return false
  }
}

const changedLine = new (class extends GutterMarker {
  elementClass = "cm-changed"
})()

const setPreview = StateEffect.define<DecorationSet>()

const preview = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(shown, { changes, effects }) {
    for (const effect of effects) if (effect.is(setPreview)) return effect.value
    return shown.map(changes)
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    // The cursor would be lost in text that isn't shown.
    EditorView.atomicRanges.of((view) => view.state.field(field)),
    gutterLineClass.compute([field], (state) =>
      RangeSet.of(
        linesOf(state.doc, state.field(field)).map((line) =>
          changedLine.range(line)
        )
      )
    ),
  ],
})

/** Shows code that would be there after a save. */
export const codePreview = () => preview

/** For another editor with the same text. */
export const samePreview = ({ state }: EditorView) =>
  preview.init(() => state.field(preview))

function linesOf(doc: Text, shown: DecorationSet) {
  const lines = new Set<number>()
  for (const at = shown.iter(); at.value; at.next()) {
    lines.add(doc.lineAt(at.from).from)
  }
  return [...lines]
}

/** Where the new code at a position is on the screen. */
export const newCodeAt = (view: EditorView, position: number) =>
  [...view.contentDOM.getElementsByClassName(NEW_CODE)]
    .find((code) => view.posAtDOM(code) === position)
    ?.getBoundingClientRect()

/** `edits` are for this text. */
export function previewOf(
  doc: Text,
  edits: TextEdit[],
  language: Language | null,
  highlighter: Highlighter
) {
  const changes = ChangeSet.of(edits, doc.length)
  // Colored as part of the whole file, or half a string would look like code.
  const text = changes.apply(doc).toString()
  const tree = edits.length > 0 ? language?.parser.parse(text) : undefined
  let moved = 0
  const shown = edits.map(({ from, to, insert }) => {
    const start = from + moved
    const end = start + insert.length
    moved += insert.length - (to - from)
    const pieces: Piece[] = []
    let at = start
    const add = (until: number, className: string) => {
      if (until > at) pieces.push({ text: text.slice(at, until), className })
      at = Math.max(at, until)
    }
    if (tree) {
      highlightTree(
        tree,
        highlighter,
        (from, to, className) => {
          add(Math.min(from, end), "")
          add(Math.min(to, end), className)
        },
        start,
        end
      )
    }
    add(end, "")
    const widget = new NewCode(pieces)
    return from === to
      ? Decoration.widget({ widget, side: 1 }).range(from)
      : Decoration.replace(insert ? { widget } : {}).range(from, to)
  })
  return setPreview.of(Decoration.set(shown, true))
}

/** Without the text at both ends that stays the same. */
export function trimEdit(
  text: string,
  { from, to, insert }: TextEdit
): TextEdit {
  let end = insert.length
  while (to > from && end > 0 && text[to - 1] === insert[end - 1]) {
    to--
    end--
  }
  let start = 0
  while (from < to && start < end && text[from] === insert[start]) {
    from++
    start++
  }
  return { from, to, insert: insert.slice(start, end) }
}
