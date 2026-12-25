import { ensureSyntaxTree, syntaxTree } from "@codemirror/language"
import type { EditorState } from "@codemirror/state"

const PARSE_MS = 50

/** Where the element that the code at a position makes starts, if any. */
export function jsxStart(state: EditorState, pos: number, side: -1 | 1) {
  const line = state.doc.lineAt(pos)
  const first = line.from + line.text.search(/\S|$/)
  const last = line.from + line.text.trimEnd().length
  // The space around a line's code stands for the code next to it.
  if (pos <= first) [pos, side] = [first, 1]
  else if (pos >= last) [pos, side] = [last, -1]

  const tree = ensureSyntaxTree(state, line.to, PARSE_MS) ?? syntaxTree(state)
  const inner = tree.resolveInner(pos, side)
  let around: typeof inner | null = inner
  while (around && around.name !== "JSXElement") around = around.parent
  const start = around?.from ?? null
  if (inner.name === "JSXText" || (start ?? -1) >= line.from) return start

  // Code like `return` or `isOpen &&` is there for the element after it.
  let next: number | null = null
  tree.iterate({
    from: line.from,
    to: line.to,
    enter({ name, from }) {
      if (name === "JSXElement" && from >= line.from) next ??= from
    },
  })
  return next ?? start
}

/** A component's name in a tag, split at its dots. */
export type ComponentTag = { from: number; to: number; name: string[] }

/** The tag at a position, unless it's a plain element such as <div>. */
export function componentTag(
  state: EditorState,
  pos: number,
  side: -1 | 1
): ComponentTag | null {
  const tree = ensureSyntaxTree(state, pos, PARSE_MS) ?? syntaxTree(state)
  let node = tree.resolveInner(pos, side)
  while (node.parent?.name === "JSXMemberExpression") node = node.parent
  const isTag = /^JSX(?:Open|SelfClosing|Close)Tag$/.test(
    node.parent?.name ?? ""
  )
  if (!isTag || !/^JSX(?:Identifier|MemberExpression)$/.test(node.name)) {
    return null
  }
  const { from, to } = node
  return { from, to, name: state.sliceDoc(from, to).split(/\s*\.\s*/) }
}
