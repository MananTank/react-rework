/** Each app registers its own links, so the browser can open it directly. */
export const EDITORS: Record<string, { label: string; link: string }> = {
  cursor: { label: "Cursor", link: "cursor://file{path}:{line}:{column}" },
  vscode: { label: "VS Code", link: "vscode://file{path}:{line}:{column}" },
  webstorm: {
    label: "WebStorm",
    link: "webstorm://open?file={path}&line={line}&column={column}",
  },
  windsurf: {
    label: "Windsurf",
    link: "windsurf://file{path}:{line}:{column}",
  },
  zed: { label: "Zed", link: "zed://file{path}:{line}:{column}" },
}

const KEY = "react-rework:editor"

export const isPreset = (editor: string) => Object.hasOwn(EDITORS, editor)

export const isLink = (text: string) =>
  /^[a-z][a-z\d+.-]*:\/\/\S+$/i.test(text) && text.includes("{path}")

/** A preset's key, or the link of a custom editor. */
export function readEditor(): string | null {
  const saved = localStorage.getItem(KEY)
  return saved && (isPreset(saved) || isLink(saved)) ? saved : null
}

export const saveEditor = (editor: string) => localStorage.setItem(KEY, editor)

export function linkTo(
  editor: string,
  { path, line, column }: { path: string; line: number; column: number }
) {
  const values: Record<string, string> = {
    // Escaped by segment, to fit both in a path and in a query.
    path: path.split("/").map(encodeURIComponent).join("/"),
    line: String(line),
    column: String(column),
  }
  const link = isPreset(editor) ? EDITORS[editor].link : editor
  return link.replace(/\{(path|line|column)\}/g, (_, key) => values[key])
}
