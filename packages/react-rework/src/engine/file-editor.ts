import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  redo,
  undo,
} from "@codemirror/commands"
import { css } from "@codemirror/lang-css"
import { javascript } from "@codemirror/lang-javascript"
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  indentUnit,
  LanguageSupport,
  syntaxHighlighting,
} from "@codemirror/language"
import { search, searchKeymap } from "@codemirror/search"
import {
  Annotation,
  ChangeSet,
  Compartment,
  EditorState,
  type Extension,
  StateEffect,
  StateField,
  type Text,
  Transaction,
  type TransactionSpec,
} from "@codemirror/state"
import {
  type Command,
  Decoration,
  type DecorationSet,
  EditorView,
  type KeyBinding,
  keymap,
  lineNumbers,
  type ViewUpdate,
} from "@codemirror/view"
import { tags } from "@lezer/highlight"
import type { TextEdit } from "../server/protocol.ts"
import {
  codePreview,
  newCodeAt,
  previewOf,
  samePreview,
  trimEdit,
} from "./code-preview.ts"
import { componentLinks } from "./component-links.ts"
import { type Definition, findDefinition } from "./definitions.ts"
import {
  difference,
  follow,
  moveTrace,
  separatorOf,
  traceText,
} from "./file-text.ts"
import { jsxStart } from "./jsx.ts"
import type { SourceLocation } from "./sources.ts"
import type { Trace } from "./traces.ts"

export type FileEditor = ReturnType<typeof createFileEditor>
export type SideEditor = ReturnType<FileEditor["openBeside"]>

const theme = EditorView.theme(
  {
    "&": { height: "100%", color: "#ffffff" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": {
      font: '12px/18px ui-monospace, "SF Mono", Menlo, monospace',
      overscrollBehavior: "contain",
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
    ".cm-lineNumbers .cm-changed": {
      color: "var(--changed)",
      boxShadow: "inset 2px 0 var(--changed)",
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

/** The line the file was opened for. It moves along with edits above it. */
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

/** How a file looks, and what a pointer can do in it. */
const codeExtensions = ({
  file,
  readText,
  onOpen,
}: {
  file: string
  /** Reads any of the project's files, to find where components are defined. */
  readText: (file: string) => Promise<string>
  onOpen: (definition: Definition) => void
}): Extension => [
  EditorView.contentAttributes.of({ "aria-label": `Source of ${file}` }),
  lineNumbers(),
  search({ top: true }),
  languageOf(file),
  syntaxHighlighting(colors),
  theme,
  target,
  codePreview(),
  componentLinks({
    find: (name) => findDefinition(file, name, readText).catch(() => null),
    onOpen,
  }),
]

/** The JSX at a point on the screen, out of what the page has from the file. */
function sourcesAt(
  view: EditorView,
  { starts }: Trace,
  edits: ChangeSet,
  { x, y }: { x: number; y: number }
) {
  const height = y - view.documentTop
  const { top, bottom } = view.lineBlockAtHeight(height)
  if (height < top || height > bottom) return []
  const { pos, assoc } = view.posAndSideAtCoords({ x, y }, false)
  const at = jsxStart(view.state, pos, assoc)
  if (at === null) return []
  return [...starts]
    .filter(([, start]) => follow(edits, start) === at)
    .map(([source]) => source)
}

/** The start of the JSX, or of its line when that JSX is gone. */
function startOf(
  doc: Text,
  { starts }: Trace,
  edits: ChangeSet,
  location: SourceLocation
) {
  const start = follow(edits, starts.get(location) ?? null)
  const line = Math.min(Math.max(location.line, 1), doc.lines)
  return (start === null ? doc.line(line) : doc.lineAt(start)).from
}

/** Scrolls to the code of an edit, and only as far as it has to. */
function showEdit(view: EditorView, { from, insert }: Omit<TextEdit, "to">) {
  const { top, bottom } = view.lineBlockAt(from)
  const { scrollDOM } = view
  const { clientHeight, scrollTop } = scrollDOM
  const room = view.defaultLineHeight
  if (top - room < scrollTop) scrollDOM.scrollTop = top - room
  else if (bottom + room > scrollTop + clientHeight) {
    scrollDOM.scrollTop = Math.min(top, bottom + room - clientHeight)
  }
  // Whole lines are easier to tell from how they start.
  if (insert.includes("\n")) return
  view.requestMeasure({
    read() {
      const code = newCodeAt(view, from)
      if (!code) return 0
      const { left } = scrollDOM.getBoundingClientRect()
      const gutter = view.contentDOM.offsetLeft
      const before = code.left - (left + gutter + room)
      const after = code.right - (left + scrollDOM.clientWidth - room)
      return before < 0 ? before : Math.max(0, Math.min(after, before))
    },
    write(distance) {
      scrollDOM.scrollLeft += distance
    },
  })
}

/** The editor that a change was typed in, on its way to the others. */
const typedIn = Annotation.define<EditorView>()

/** Repeats a change as it is, since the first editor has adjusted it already. */
const repeat = (
  { changes, transactions }: ViewUpdate,
  from: EditorView
): TransactionSpec => {
  const event = transactions.at(-1)?.annotation(Transaction.userEvent)
  return {
    changes,
    annotations: [
      typedIn.of(from),
      ...(event ? [Transaction.userEvent.of(event)] : []),
    ],
    filter: false,
  }
}

const originOf = ({ transactions }: ViewUpdate) =>
  transactions.at(-1)?.annotation(typedIn)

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
  readText: (file: string) => Promise<string>
  onDirty: (isDirty: boolean) => void
  onSave: () => void
  onOpen: (definition: Definition) => void
}) {
  const separator = new Compartment()
  const support = languageOf(file)
  const language = support instanceof LanguageSupport ? support.language : null
  let isDirty = false
  /** More editors with the same text, which this one keeps the history of. */
  const beside = new Set<EditorView>()

  const editing = (historyKeys: readonly KeyBinding[]): Extension => [
    EditorState.readOnly.of(isReadOnly),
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
      ...historyKeys,
      ...defaultKeymap,
    ]),
    codeExtensions({ file, readText, onOpen }),
    indentOnInput(),
    indentUnit.of(/^\t/m.test(text) ? "\t" : "  "),
    bracketMatching(),
  ]

  const view = new EditorView({
    state: EditorState.create({
      doc: text,
      extensions: [
        separator.of(separatorOf(text)),
        editing(historyKeymap),
        history(),
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          const { changes } = update
          edits = edits.compose(changes)
          place = place?.map(changes) ?? null
          const origin = originOf(update)
          for (const other of beside) {
            if (other !== origin) other.dispatch(repeat(update, view))
          }
          checkDirty()
        }),
      ],
    }),
  })
  let saved = view.state.doc
  /** Its element is taken out of the page while the window is minimized. */
  let place: StateEffect<unknown> | null = null
  /** Sent to a line before it was in the page, so it takes the focus there. */
  let takesFocus = false

  /** The edits it shows, for the text on disk. */
  let previewed: TextEdit[] = []

  const trace = traceText(file, saved)
  /** What was typed since the text that the page runs. */
  let edits = ChangeSet.empty(saved.length)

  function rebase() {
    // Whoever saved it from elsewhere has moved the trace along already.
    if (!trace.text.eq(saved)) moveTrace(trace, edits, saved)
    edits = ChangeSet.empty(saved.length)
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
      const effects = separator.reconfigure(separatorOf(next))
      for (const each of [view, ...beside]) each.dispatch({ effects })
      saved = view.state.toText(next)
      view.dispatch({
        changes: difference(view.state.doc, saved),
        // Undoing it would bring back text that isn't on disk anymore.
        annotations: Transaction.addToHistory.of(false),
      })
      checkDirty()
    },

    /**
     * Shows what these edits to the file on disk would make of it. `isFollowing`
     * brings what's new into view, in the smaller editors.
     */
    preview(planned: TextEdit[], isFollowing: boolean) {
      if (planned.length === 0 && previewed.length === 0) return
      // Not if typing went on during a save, since `edits` began before it.
      const isKnown = trace.text.eq(saved)
      const text = saved.toString()
      const before = previewed
      previewed = isKnown ? planned.map((edit) => trimEdit(text, edit)) : []
      const toShown = ({ from, to, insert }: TextEdit) => ({
        from: edits.mapPos(from),
        to: edits.mapPos(to),
        insert,
      })
      const own = previewed
        // Typing in the same code goes first.
        .filter(({ from, to }) => !edits.touchesRange(from, to))
      const effects = previewOf(
        view.state.doc,
        own.map(toShown),
        language,
        colors
      )
      for (const each of [view, ...beside]) each.dispatch({ effects })
      const added = own.find(
        ({ from, insert }) =>
          !before.some((same) => same.from === from && same.insert === insert)
      )
      if (!isFollowing || !added) return
      for (const side of beside) {
        if (!side.hasFocus) showEdit(side, toShown(added))
      }
    },

    /** Back to the text on disk. Undo still brings the edits back. */
    discard() {
      view.dispatch({ changes: difference(view.state.doc, saved) })
    },

    goTo(location: SourceLocation) {
      const from = startOf(view.state.doc, trace, edits, location)
      const scroll = EditorView.scrollIntoView(from, { y: "center" })
      if (!view.dom.isConnected) place = scroll
      view.dispatch({
        selection: { anchor: from },
        effects: [setTarget.of(from), scroll],
      })
      // Escape and Cmd+S are for the window with the focus.
      if (view.dom.isConnected) view.focus()
      else takesFocus = true
    },

    attach(parent: HTMLElement) {
      parent.append(view.dom)
      view.setRoot(parent.getRootNode() as ShadowRoot)
      if (place) view.dispatch({ effects: place })
      view.requestMeasure()
      if (takesFocus) view.focus()
      takesFocus = false
      return () => {
        place = view.scrollSnapshot()
        view.dom.remove()
      }
    },

    focus: () => view.focus(),

    /** The JSX at a point on the screen that the page has something from. */
    sourcesAt: (x: number, y: number) =>
      sourcesAt(view, trace, edits, { x, y }),

    /** A second editor for a smaller place, while the first one stays. */
    openBeside() {
      /** Leaves the cursor where the first editor's history puts it. */
      const inHistory =
        (command: Command): Command =>
        (side) => {
          if (!command(view)) return false
          const { selection } = view.state
          side.dispatch({ selection, scrollIntoView: true })
          return true
        }
      const side = new EditorView({
        state: EditorState.create({
          doc: view.state.doc,
          extensions: [
            separator.of(separator.get(view.state) ?? []),
            samePreview(view),
            editing(
              historyKeymap.flatMap((binding) =>
                binding.run === undo || binding.run === redo
                  ? { ...binding, run: inHistory(binding.run) }
                  : []
              )
            ),
            // From a menu or a gesture, instead of the keys.
            EditorView.domEventHandlers({
              beforeinput(event, side) {
                const command = { historyUndo: undo, historyRedo: redo }[
                  event.inputType
                ]
                if (!command) return false
                event.preventDefault()
                return inHistory(command)(side)
              },
            }),
            // Centering a line would also scroll the panel around it.
            EditorView.scrollHandler.of((side, { head }, { y }) => {
              if (y !== "center") return false
              const { top, height } = side.lineBlockAt(head)
              const { scrollDOM } = side
              scrollDOM.scrollTop = top - (scrollDOM.clientHeight - height) / 2
              scrollDOM.scrollLeft = 0
              return true
            }),
            EditorView.updateListener.of((update) => {
              if (!update.docChanged || originOf(update)) return
              // Undo returns to the selection from before the change.
              const { selection } = update.startState
              if (!view.state.selection.eq(selection)) {
                view.dispatch({ selection })
              }
              view.dispatch({
                ...repeat(update, side),
                selection: update.state.selection,
              })
            }),
          ],
        }),
      })
      beside.add(side)

      return {
        /** Leaves the focus where it is, unlike the first editor. */
        goTo(location: SourceLocation) {
          const from = startOf(side.state.doc, trace, edits, location)
          side.dispatch({
            selection: { anchor: from },
            effects: [
              setTarget.of(from),
              EditorView.scrollIntoView(from, { y: "center" }),
            ],
          })
        },

        attach(parent: HTMLElement) {
          parent.append(side.dom)
          side.setRoot(parent.getRootNode() as ShadowRoot)
          side.requestMeasure()
          return () => side.dom.remove()
        },

        sourcesAt: (x: number, y: number) =>
          sourcesAt(side, trace, edits, { x, y }),

        destroy() {
          beside.delete(side)
          side.destroy()
        },
      }
    },

    destroy: () => view.destroy(),
  }
}
