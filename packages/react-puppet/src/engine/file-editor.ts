import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from "@codemirror/commands"
import { css } from "@codemirror/lang-css"
import { javascript } from "@codemirror/lang-javascript"
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language"
import { search, searchKeymap } from "@codemirror/search"
import {
  ChangeSet,
  Compartment,
  EditorState,
  MapMode,
  StateEffect,
  StateField,
  type Text,
  Transaction,
} from "@codemirror/state"
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  lineNumbers,
} from "@codemirror/view"
import { tags } from "@lezer/highlight"
import { componentLinks } from "./component-links.ts"
import { type Definition, findDefinition } from "./definitions.ts"
import { jsxStart } from "./jsx.ts"
import type { SourceLocation } from "./sources.ts"

export type FileEditor = ReturnType<typeof createFileEditor>

const theme = EditorView.theme(
  {
    "&": { height: "100%", color: "#ffffff" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      font: '12px/18px ui-monospace, "SF Mono", Menlo, monospace',
      overscrollBehavior: "contain",
      scrollbarWidth: "thin",
    },
    ".cm-content": { padding: "8px 0", caretColor: "#ffffff" },
    ".cm-line": { padding: "0 16px 0 8px" },
    ".cm-gutters": {
      border: "0",
      backgroundColor: "var(--surface)",
      color: "var(--muted)",
    },
    ".cm-lineNumbers .cm-gutterElement": { padding: "0 8px 0 14px" },
    ".cm-target": {
      backgroundColor: "color-mix(in oklab, var(--accent) 22%, transparent)",
    },
    ".cm-link, .cm-link *": {
      color: "var(--accent)",
      textDecoration: "underline",
      textUnderlineOffset: "3px",
      cursor: "pointer",
    },
    ".cm-content ::selection": {
      backgroundColor: "color-mix(in oklab, var(--accent) 45%, transparent)",
    },
    ".cm-panels": {
      borderColor: "var(--line)",
      backgroundColor: "var(--surface)",
      color: "var(--text)",
    },
  },
  { dark: true }
)

/** After Vesper, which the site's own code blocks use. */
const colors = HighlightStyle.define([
  { tag: tags.comment, color: "#8b8b8b" },
  {
    tag: [tags.keyword, tags.operator, tags.punctuation, tags.bracket],
    color: "#a0a0a0",
  },
  {
    tag: [tags.string, tags.special(tags.string), tags.regexp],
    color: "#99ffe4",
  },
  {
    tag: [
      tags.number,
      tags.bool,
      tags.null,
      tags.typeName,
      tags.className,
      tags.tagName,
      tags.attributeName,
      tags.function(tags.variableName),
      tags.function(tags.propertyName),
    ],
    color: "#ffc799",
  },
])

const setTarget = StateEffect.define<number>()

/** The line the window was opened for. It moves along with edits above it. */
const target = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(lines, { changes, effects }) {
    for (const effect of effects) {
      if (!effect.is(setTarget)) continue
      const line = Decoration.line({ class: "cm-target" })
      return Decoration.set([line.range(effect.value)])
    }
    return lines.map(changes)
  },
  provide: (field) => EditorView.decorations.from(field),
})

function languageOf(file: string) {
  if (/\.css$/i.test(file)) return css()
  if (!/\.[mc]?[jt]sx?$/i.test(file)) return []
  return javascript({
    // In plain TypeScript, <T> is a type and not a tag.
    jsx: !/\.[mc]?ts$/i.test(file),
    typescript: /\.[mc]?tsx?$/i.test(file),
  })
}

/** Only this one splits lines, so any other ending is kept as it is. */
const separatorOf = (text: string) =>
  EditorState.lineSeparator.of(text.includes("\r\n") ? "\r\n" : "\n")

export function createFileEditor({
  file,
  text,
  isReadOnly,
  readText,
  onDirty,
  onSave,
  onOpen,
}: {
  file: string
  text: string
  isReadOnly: boolean
  /** Reads any of the project's files, to find where components are defined. */
  readText: (file: string) => Promise<string>
  onDirty: (isDirty: boolean) => void
  onSave: () => void
  onOpen: (definition: Definition) => void
}) {
  const separator = new Compartment()
  let isDirty = false

  const view = new EditorView({
    state: EditorState.create({
      doc: text,
      extensions: [
        separator.of(separatorOf(text)),
        EditorState.readOnly.of(isReadOnly),
        EditorView.contentAttributes.of({ "aria-label": `Source of ${file}` }),
        keymap.of([
          {
            key: "Mod-s",
            preventDefault: true,
            run: () => {
              onSave()
              return true
            },
          },
          indentWithTab,
          ...searchKeymap,
          ...historyKeymap,
          ...defaultKeymap,
        ]),
        lineNumbers(),
        history(),
        indentOnInput(),
        indentUnit.of(/^\t/m.test(text) ? "\t" : "  "),
        bracketMatching(),
        search({ top: true }),
        languageOf(file),
        syntaxHighlighting(colors),
        theme,
        target,
        componentLinks({
          find: (name) =>
            findDefinition(file, name, readText).catch(() => null),
          onOpen,
        }),
        EditorView.updateListener.of(({ docChanged, changes }) => {
          if (!docChanged) return
          edits = edits.compose(changes)
          checkDirty()
        }),
      ],
    }),
  })
  let saved = view.state.doc
  /** Its element is taken out of the page while the window is minimized. */
  let place: StateEffect<unknown> | null = null

  /** The text that the page runs, and what was typed since. */
  let base = saved
  let edits = ChangeSet.empty(base.length)
  /**
   * Where the JSX of each source starts in `base`, or null once it's gone.
   * React keeps the line an element was first made at, even after a hot update,
   * so saving has to move these along.
   */
  const starts = new Map<SourceLocation, number | null>()

  const moved = (start: number | null) =>
    start === null ? null : edits.mapPos(start, 1, MapMode.TrackAfter)

  function rebase() {
    if (base !== saved) {
      for (const [source, start] of starts) starts.set(source, moved(start))
    }
    base = saved
    edits = ChangeSet.empty(base.length)
  }

  /** Undoing back to what's on disk makes it clean again. */
  function checkDirty() {
    const next = !view.state.doc.eq(saved)
    if (!next) rebase()
    if (next === isDirty) return
    isDirty = next
    onDirty(next)
  }

  return {
    getDoc: () => view.state.doc,

    /** With the file's own line endings. */
    getText: () => view.state.sliceDoc(),

    markSaved(doc: Text) {
      saved = doc
      checkDirty()
    },

    /** Replaces only what differs, so the cursor and the scroll stay put. */
    setText(next: string) {
      view.dispatch({ effects: separator.reconfigure(separatorOf(next)) })
      const { doc } = view.state
      const nextDoc = view.state.toText(next)
      const [before, after] = [doc.toString(), nextDoc.toString()]
      const shorter = Math.min(before.length, after.length)
      let start = 0
      while (start < shorter && before[start] === after[start]) start++
      let end = 0
      while (
        end < shorter - start &&
        before[before.length - 1 - end] === after[after.length - 1 - end]
      ) {
        end++
      }
      saved = nextDoc
      const transaction = view.state.update({
        changes: {
          from: start,
          to: before.length - end,
          insert: nextDoc.slice(start, after.length - end),
        },
        // Undoing it would bring back text that isn't on disk anymore.
        annotations: Transaction.addToHistory.of(false),
      })
      place = place?.map(transaction.changes) ?? null
      view.dispatch(transaction)
      checkDirty()
    },

    goTo(line: number) {
      const { doc } = view.state
      const { from } = doc.line(Math.min(Math.max(line, 1), doc.lines))
      const scroll = EditorView.scrollIntoView(from, { y: "center" })
      if (!view.dom.isConnected) place = scroll
      view.dispatch({
        selection: { anchor: from },
        effects: [setTarget.of(from), scroll],
      })
      // Escape and Cmd+S are for the window with the focus. A new one takes it.
      if (view.dom.isConnected) view.focus()
    },

    attach(parent: HTMLElement) {
      parent.append(view.dom)
      view.setRoot(parent.getRootNode() as ShadowRoot)
      if (place) view.dispatch({ effects: place })
      view.requestMeasure()
      return () => {
        place = view.scrollSnapshot()
        view.dom.remove()
      }
    },

    trace(sources: SourceLocation[]) {
      for (const source of sources) {
        if (starts.has(source) || source.line > base.lines) continue
        const start = base.line(source.line).from + source.column - 1
        // If not, the page runs another version of this file.
        if (base.sliceString(start, start + 1) === "<") {
          starts.set(source, start)
        }
      }
    },

    /** The traced JSX at a point on the screen. */
    sourcesAt(x: number, y: number) {
      const height = y - view.documentTop
      const { top, bottom } = view.lineBlockAtHeight(height)
      if (height < top || height > bottom) return []
      const { pos, assoc } = view.posAndSideAtCoords({ x, y }, false)
      const at = jsxStart(view.state, pos, assoc)
      if (at === null) return []
      return [...starts]
        .filter(([, start]) => moved(start) === at)
        .map(([source]) => source)
    },

    destroy: () => view.destroy(),
  }
}
