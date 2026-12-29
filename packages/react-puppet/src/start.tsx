import { type FiberRoot, instrument } from "bippy"
import { createRoot } from "react-dom/client"
import {
  goBack,
  isInspectingSpacing,
  isPicking,
  minimizeFiles,
  onCommit,
  stopPicking,
} from "./store.ts"
import { Picker } from "./ui/picker.tsx"
import { CODE } from "./ui/placement.ts"
import { Shell } from "./ui/shell.tsx"
import { styles } from "./ui/styles.ts"

/** Adds the floating button that opens the component tree. */
export function start() {
  const host = mount()

  instrument({
    name: "react-puppet",
    onCommitFiberRoot: (_, root) => {
      const { containerInfo } = root as FiberRoot & { containerInfo: Node }
      if (containerInfo.getRootNode() === host.shadowRoot) return
      // A root that owns the whole document can clear it when it recovers.
      if (!host.isConnected) document.documentElement.append(host)
      onCommit(root)
    },
  })

  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape") return
      // Elsewhere on the page, Escape still belongs to the page.
      const [target] = event.composedPath()
      if (isPicking()) stopPicking()
      // An open menu, a drag or a half-typed value cancels itself first.
      else if (
        target instanceof Element &&
        target.closest("[data-takes-escape], .cm-panel")
      ) {
        return
      } else if (event.target === host || isInspectingSpacing()) {
        const id =
          target instanceof Element &&
          target.closest<HTMLElement>("[data-window]")?.dataset.window
        if (event.target === host && id === CODE) minimizeFiles()
        else goBack()
      } else return
      event.preventDefault()
      event.stopPropagation()
    },
    { capture: true }
  )
}

function mount() {
  const host = document.createElement("react-puppet")
  host.style.cssText = "position: fixed; z-index: 2147483647;"
  const shadow = host.attachShadow({ mode: "open" })
  const sheet = document.createElement("style")
  sheet.textContent = styles
  const container = document.createElement("div")
  shadow.append(sheet, container)

  // Typing in the panel shouldn't trigger the page's own shortcuts.
  for (const type of ["keydown", "keyup", "keypress"]) {
    host.addEventListener(type, (event) => event.stopPropagation())
  }
  hidePresses(host)

  // Beside <body>: an open modal makes everything inside <body> inert.
  document.documentElement.append(host)
  createEarlyRoot(container).render(
    <>
      <Picker host={host} />
      <Shell root={shadow} />
    </>
  )
  return host
}

/**
 * Any root marks its document as listened to, though it only adds one listener
 * there. A page that hydrates the whole document later would see the mark, skip
 * its own listeners and ignore every click. So take the mark back.
 */
function createEarlyRoot(container: Element) {
  const marks = () =>
    Object.keys(document).filter((key) => key.startsWith("_reactListening"))
  const before = marks()
  const root = createRoot(container)
  for (const mark of marks()) {
    if (!before.includes(mark)) Reflect.deleteProperty(document, mark)
  }
  return root
}

/**
 * A press outside a menu closes it, and the page can hear that before this
 * host does. So stop every press at the window and repeat it inside the shadow
 * root, where the page can't see it and an open menu stays open to inspect.
 */
function hidePresses(host: HTMLElement) {
  for (const type of [
    "pointerdown",
    "mousedown",
    "pointerup",
    "mouseup",
    "click",
  ] as const) {
    window.addEventListener(
      type,
      (event: MouseEvent) => {
        if (event.target !== host) return
        const target = event.composedPath()[0] as Element
        // Selecting text needs the real events, up to the document.
        if (target.closest(".cm-editor")) return
        // A click flips switches by itself, so a repeat would flip them back.
        if (type === "click" && target.closest(".panel")) return
        event.stopImmediatePropagation()
        const { clientX, clientY, button, buttons, detail } = event
        const { pointerId, pointerType } = event as PointerEvent
        const isAllowed = target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: false,
            clientX,
            clientY,
            button,
            buttons,
            detail,
            pointerId,
            pointerType,
          })
        )
        if (!isAllowed) event.preventDefault()
      },
      { capture: true }
    )
  }
}
