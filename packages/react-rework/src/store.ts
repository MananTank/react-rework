import { type FiberRoot, getFiberById } from "bippy"
import { useSyncExternalStore } from "react"
import { readEditor, saveEditor } from "./engine/editors.ts"
import { type Change, getChanges, reapplyProps } from "./engine/overrides.ts"
import { spacingEdits } from "./engine/spacing/edits.ts"
import {
  measure,
  type Reading,
  type Source,
  type Space,
} from "./engine/spacing/geometry.ts"
import { createOriginLookup } from "./engine/spacing/origin.ts"
import { withInstances } from "./engine/spacing/instances.ts"
import type { Outcome } from "./engine/save-changes.ts"
import { type Details, prepareDetails, readDetails } from "./engine/inspect.ts"
import { hasDisk } from "./engine/disk.ts"
import {
  createSession,
  type FileSession,
  showPreviews,
} from "./engine/file-session.ts"
import {
  isUnresolved,
  locationOf,
  openInEditor,
  resolveFrames,
  type SourceLocation,
} from "./engine/sources.ts"
import {
  followRefresh,
  followStructure,
  remove,
  structureChanges,
} from "./engine/structure.ts"
import {
  hostNodes,
  loadTree,
  locate,
  nodeAt,
  pathTo,
  rootOf,
  traceSources,
  type Tree,
  type TreeNode,
} from "./engine/tree.ts"
import { isTracing, setSources } from "./engine/traces.ts"
import {
  CODE,
  codePlacement,
  freeDock,
  type Placement,
  type Placements,
  savePlacement,
  TREE,
  treePlacement,
  type WindowId,
} from "./ui/placement.ts"
import { reveal } from "./ui/reveal.ts"

/** Tree and Changes are about the page, the others about one element. */
export type SectionName =
  | "Tree"
  | "Spacing"
  | "Props"
  | "State"
  | "Force"
  | "Code"
  | "Changes"

export type OpenFile = { location: SourceLocation; session: FileSession }

type State = {
  /** Kept by name, so browsing the tree leaves them as they are. */
  folded: ReadonlySet<SectionName>
  isPicking: boolean
  /** Present when the selected node was picked through its spacing. */
  spacing: Reading | null
  isOpen: boolean
  tree: Tree | null
  selected: TreeNode | null
  /** Several when one piece of code made them all. */
  hovered: TreeNode[]
  expanded: ReadonlySet<string>
  details: Details | null
  /** Counts selections, since a refresh can replace the selected node too. */
  visit: number
  /** False while the source is still being read for more props and state. */
  isSettled: boolean
  changes: Change[]
  /** How the last save went, also for the changes that it's done with. */
  outcomes: ReadonlyMap<Change, Outcome>
  /** A preset's key, or the link of a custom editor. */
  editor: string | null
  /** Shown in place of the sections. `pending` opens once an editor is chosen. */
  settings: { pending: SourceLocation | null } | null
  /** The tabs of the code window, which keeps them while it's minimized. */
  files: OpenFile[]
  /** The path of the file whose tab is showing. */
  activeFile: string | null
  isCodeOpen: boolean
  /** Whether hovering code in its window outlines what it made on the page. */
  isHighlighting: boolean
  /** The window above the other one. */
  front: WindowId
  placements: Placements
}

const NONE: State["outcomes"] = new Map()

const FOLDED_KEY = "react-rework:folded"

function readFolded(): State["folded"] {
  try {
    const names = JSON.parse(localStorage.getItem(FOLDED_KEY) ?? "")
    if (Array.isArray(names)) return new Set(names)
  } catch {
    // Nothing was folded yet, or it's someone else's value under the same key.
  }
  // Its title says how many there are, which is enough while you edit.
  return new Set(["Changes"])
}

const treeSpot = treePlacement()

let state: State = {
  folded: readFolded(),
  isPicking: false,
  spacing: null,
  isOpen: false,
  tree: null,
  selected: null,
  hovered: [],
  expanded: new Set(),
  details: null,
  visit: 0,
  isSettled: true,
  changes: [],
  outcomes: NONE,
  editor: readEditor(),
  settings: null,
  files: [],
  activeFile: null,
  isCodeOpen: false,
  isHighlighting: true,
  front: TREE,
  placements: { tree: treeSpot, code: codePlacement(treeSpot) },
}

const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const getState = () => state

export const useRework = () =>
  useSyncExternalStore(subscribe, getState, getState)

function update(next: Partial<State>) {
  state = { ...state, ...next }
  for (const listener of listeners) listener()
  if (next.changes) previewChanges()
}

const allChanges = () => [
  ...structureChanges(),
  ...getChanges(),
  ...spacingEdits.list(),
]

/* Reading the page */

const REFRESH_MS = 100

let wanted: FiberRoot | null = null
let loading: Promise<void> | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let refreshedAt = 0

/** Called after every commit of the page's own React roots. */
export function onCommit(root: FiberRoot) {
  followRefresh(root.current)
  followStructure()
  queueMicrotask(reapplyProps)
  if (!state.isOpen && !state.isPicking && !state.isCodeOpen) return
  if (root !== state.tree?.root || timer) return
  // The first commit shows up right away, and only a burst has to wait.
  const wait = Math.max(0, refreshedAt + REFRESH_MS - Date.now())
  timer = setTimeout(() => {
    timer = undefined
    refreshedAt = Date.now()
    void refresh(root)
  }, wait)
}

/** Resolves once the tree is current, even if a load was already running. */
function refresh(root: FiberRoot): Promise<void> {
  wanted = root
  loading ??= loadWanted()
  return loading
}

async function loadWanted() {
  try {
    while (wanted) {
      const root = wanted
      wanted = null
      const tree = await loadTree(root)
      const before = state.selected
      const selected = before && survivor(tree, before)
      const hovered = () =>
        state.hovered.flatMap(({ id }) => tree.byId.get(id) ?? [])
      await Promise.all([
        selected && locate(selected),
        selected && prepareDetails(selected),
        ...hovered().map(locate),
        isFollowing() && findSources(tree).then(setSources),
      ])
      // Something else was chosen in the meantime, so don't switch back.
      if (state.selected !== before) {
        wanted ??= root
        continue
      }
      const layoutChanged =
        state.tree?.byId.size !== tree.byId.size ||
        state.spacing?.space.sources.some((source) =>
          source.instances?.some((el) => !el.isConnected)
        )
      update({
        tree,
        expanded:
          state.tree?.root === root
            ? state.expanded
            : new Set([...state.expanded, ...firstLevels(tree.nodes)]),
        selected,
        hovered: hovered(),
        details: selected && readDetails(selected),
        isSettled: true,
        changes: allChanges(),
      })
      if (layoutChanged && state.spacing)
        void regroupSpacing(tree, state.spacing.space)
    }
  } finally {
    loading = null
  }
}

/** Whether edits to a file have to move the lines that React knows. */
const isFollowing = () => state.files.length > 0 || isTracing()

/** The JSX of everything on the page, and of what was taken off it. */
async function findSources(tree: Tree) {
  const usages = structureChanges().map(({ jsx }) => jsx.usage)
  await Promise.all([
    traceSources(tree),
    resolveFrames(usages.filter(isUnresolved)),
  ])
  return [
    ...tree.bySource.keys(),
    ...usages.flatMap((usage) => locationOf(usage) ?? []),
  ]
}

const FIRST_ROWS = 16

/** Opens the tree from the root down, as far as it stays easy to scan. */
function firstLevels(roots: TreeNode[]): ReadonlySet<string> {
  const expanded = new Set<string>()
  let rows = roots.length
  for (let level = roots; level.length > 0;) {
    const next = level.flatMap(({ children }) => children)
    rows += next.length
    if (rows > FIRST_ROWS) break
    for (const { id, children } of level) if (children.length) expanded.add(id)
    level = next
  }
  return expanded
}

/** Forcing an error unmounts the component, so fall back to its parent. */
function survivor(tree: Tree, node: TreeNode): TreeNode | null {
  for (let at: TreeNode | null = node; at; at = at.parent) {
    const match = tree.byId.get(at.id)
    if (match) return match
  }
  return null
}

async function treeAt(element: Element): Promise<Tree | null> {
  const root = rootOf(element)
  if (!root) return null
  if (state.tree?.root !== root) await refresh(root)
  return state.tree?.root === root ? state.tree : null
}

/* Actions */

/** Resolving source files takes a moment, so begin before they're needed. */
export async function preload() {
  const root = state.tree?.root.current.child ? state.tree.root : firstRoot()
  if (root) await refresh(root)
}

function firstRoot() {
  for (const element of document.body.querySelectorAll("*")) {
    const root = rootOf(element)
    if (root) return root
  }
  return null
}

const OPEN_WAIT_MS = 150

export async function open() {
  // Usually enough for the panel to open with the tree already in it.
  await Promise.race([
    preload(),
    new Promise((resolve) => setTimeout(resolve, OPEN_WAIT_MS)),
  ])
  update({ isOpen: true })
}

export function startPicking() {
  update({ isPicking: true, hovered: [], settings: null, spacing: null })
  void preload()
}

export const dismissSpacing = () => update({ spacing: null })
export const hasPickedSpace = () => !!state.spacing

// Refresh the winning CSS rules for the panel, including responsive variants.
function readSpacing(space: Space) {
  const lookup = createOriginLookup()
  return measure({
    ...space,
    sources: space.sources.map((source) =>
      spacingEdits.resolve(source, lookup)
    ),
  })
}

async function regroupSpacing(tree: Tree, space: Space) {
  const next = await withInstances(tree, space)
  if (state.spacing?.space !== space || tree !== state.tree) return
  for (const source of next.sources) spacingEdits.regroup(source)
  update({ spacing: readSpacing(next), changes: allChanges() })
}

export function refreshSpacing(space: Space, resized: boolean) {
  if (state.spacing?.space !== space) return
  if (space.sources.some(({ element }) => !element.isConnected)) {
    dismissSpacing()
    return
  }
  update({ spacing: resized ? readSpacing(space) : measure(space) })
}

export function editSpacing(source: Source, value: number | null) {
  const { spacing, tree, selected } = state
  if (!spacing) return
  if (value === null) spacingEdits.restore(source)
  else spacingEdits.apply(source, value)
  update({ changes: allChanges(), spacing: measure(spacing.space) })
  // A compound gap can include margins on two different nodes.
  const node = tree && nodeAt(tree, source.element)
  if (node && node !== selected) void select(node)
}

export function toggleSection(name: SectionName) {
  const isFolded = !state.folded.has(name)
  fold(name, isFolded)
  // Results of a save were read by then.
  if (name === "Changes" && isFolded) update({ outcomes: NONE })
}

function fold(name: SectionName, isFolded: boolean) {
  if (state.folded.has(name) === isFolded) return
  const folded = new Set(state.folded)
  if (isFolded) folded.add(name)
  else folded.delete(name)
  localStorage.setItem(FOLDED_KEY, JSON.stringify([...folded]))
  update({ folded })
}

export const stopPicking = () => update({ isPicking: false, hovered: [] })

let hoverRequest = 0

export async function hoverElement(element: Element | null) {
  const request = ++hoverRequest
  const tree = element && (await treeAt(element))
  if (!state.isPicking || request !== hoverRequest) return
  const node = tree && nodeAt(tree, element)
  hover(node ? [node] : [])
}

export async function pickElement(element: Element, space: Space | null) {
  const target = space?.owner ?? space?.sources[0].element ?? element
  const tree = await treeAt(target)
  const node = tree && nodeAt(tree, target)
  if (!state.isPicking || !tree || !node) return
  const picked = space && (await withInstances(tree, space))
  if (!state.isPicking || !target.isConnected) return
  if (picked) for (const source of picked.sources) spacingEdits.regroup(source)
  update({
    isPicking: false,
    isOpen: true,
    hovered: [],
    spacing: picked && readSpacing(picked),
    outcomes: NONE,
  })
  if (picked) fold("Spacing", false)
  await select(node)
}

export function hover(nodes: TreeNode[]) {
  const { hovered } = state
  if (
    nodes.length === hovered.length &&
    nodes.every((node, i) => node === hovered[i])
  ) {
    return
  }
  clearTimeout(settling)
  settling = undefined
  update({ hovered: nodes })
  if (nodes.every(({ location }) => location)) return
  void Promise.all(nodes.map(locate)).then(() => {
    if (state.hovered === nodes) update({ hovered: [...nodes] })
  })
}

/** Every node that these pieces of code made, such as each item of a list. */
export const hoverSources = (sources: SourceLocation[]) =>
  hover(sources.flatMap((source) => state.tree?.bySource.get(source) ?? []))

/** Rows and lines only crossed on the way to another don't move the page. */
const SETTLE_MS = 150

let settling: ReturnType<typeof setTimeout> | undefined

/** Scrolls to what's hovered, once the pointer stays on it. */
export function followPointer(move: { movementX: number; movementY: number }) {
  // Scrolling can shift the tree's rows under a pointer that rests, and
  // following those would scroll again. Safari calls that a move as well.
  if (move.movementX === 0 && move.movementY === 0) return
  // Once per hover, so scrolling away from it by hand stays possible.
  settling ??= setTimeout(() => reveal(state.hovered), SETTLE_MS)
}

async function select(node: TreeNode) {
  const expanded = new Set(state.expanded)
  for (const ancestor of pathTo(node)) expanded.add(ancestor.id)
  update({
    selected: node,
    visit: state.visit + 1,
    expanded,
    details: readDetails(node),
    isSettled: false,
  })
  await Promise.all([locate(node), prepareDetails(node)])
  if (state.selected === node) {
    update({ details: readDetails(node), isSettled: true })
  }
}

export function selectInTree(node: TreeNode) {
  update({
    outcomes: NONE,
    spacing: node === state.selected ? state.spacing : null,
  })
  return select(node)
}

export function toggle(node: TreeNode, isExpanded: boolean) {
  const expanded = new Set(state.expanded)
  if (isExpanded) expanded.add(node.id)
  else expanded.delete(node.id)
  update({ expanded })
}

export const close = () =>
  update({
    isOpen: false,
    isPicking: false,
    spacing: null,
    hovered: [],
    settings: null,
    outcomes: NONE,
  })

export const openSettings = (pending: SourceLocation | null = null) =>
  update({ settings: { pending }, hovered: [] })

export const closeSettings = () => update({ settings: null })

export function goBack() {
  if (state.settings) closeSettings()
  else if (state.spacing) dismissSpacing()
  else close()
}

/** Asks for an editor first when none has been chosen yet. */
export function openFile(location: SourceLocation) {
  if (state.editor) void openInEditor(state.editor, location)
  else openSettings(location)
}

export function chooseEditor(editor: string) {
  const pending = state.settings?.pending
  saveEditor(editor)
  update({ editor, settings: pending ? null : state.settings })
  if (pending) void openInEditor(editor, pending)
}

export const isPicking = () => state.isPicking

export function undoChange(change: Change) {
  change.undo()
  // Inline styles don't trigger a React commit to refresh the list.
  if (change.kind === "spacing") update({ changes: allChanges() })
  if (state.spacing) refreshSpacing(state.spacing.space, false)
}

export const undoEverything = () => {
  spacingEdits.reset()
  for (const change of [...getChanges(), ...structureChanges()]) change.undo()
  update({ changes: allChanges(), outcomes: NONE })
  if (state.spacing) refreshSpacing(state.spacing.space, false)
}

let saving: Promise<void> | null = null

/**
 * Writes the changes into the code. Those it can't write stay, with a reason.
 * One that would change more than itself waits until it's the confirmed one.
 */
export const saveChanges = (confirmed: Change | null = null) =>
  (saving ??= save(confirmed).finally(() => (saving = null)))

async function save(confirmed: Change | null) {
  const { tree } = state
  if (!tree) return
  // Its values are about to be the code's own, so what was measured is old.
  dismissSpacing()
  const [engine, sources] = await Promise.all([
    import("./engine/save-changes.ts"),
    findSources(tree),
  ])
  setSources(sources)
  const saved = [...state.outcomes].filter(([, { kind }]) => kind === "saved")
  const outcomes = await engine.saveChanges(allChanges(), tree, confirmed)
  update({
    changes: allChanges(),
    outcomes: new Map([...(confirmed ? saved : []), ...outcomes]),
  })
}

/** The ones in the panel, which can have a tab as well. */
const inPanel = new Set<OpenFile>()

/** About as often as the code can be read while a slider moves. */
const PREVIEW_MS = 60

/** The changes that the open files show, to tell when there's another. */
let previewed = ""
let wantsPreview = false
let isPreviewing = false

const writable = () =>
  state.changes.filter(
    ({ kind }) => kind !== "state" && kind !== "loading" && kind !== "error"
  )

/** Shows the changes in the open files, as saving would write them. */
function previewChanges(isNewText = false) {
  if (!hasDisk) return
  if (state.files.length === 0 && inPanel.size === 0) {
    // The next file to open brings them back.
    if (previewed) showPreviews({}, false)
    previewed = ""
    return
  }
  const next = writable()
    .map((change) => `${change.id} ${"to" in change && String(change.to)}`)
    .join("\n")
  if (next === previewed && !isNewText) return
  const isEdit = next !== previewed && !isNewText
  previewed = next
  if (next) void planPreviews(isEdit)
  else showPreviews({}, false)
}

let isFollowingEdit = false

async function planPreviews(isEdit: boolean) {
  wantsPreview = true
  isFollowingEdit ||= isEdit
  if (isPreviewing) return
  isPreviewing = true
  try {
    while (wantsPreview) {
      await new Promise((resolve) => setTimeout(resolve, PREVIEW_MS))
      wantsPreview = false
      const { tree } = state
      if (!tree) continue
      const { planPreview } = await import("./engine/save-changes.ts")
      const files = await planPreview(writable(), tree).catch(() => ({}))
      // They can all be undone or saved by now.
      if (!previewed) continue
      showPreviews(files, isFollowingEdit)
      isFollowingEdit = false
    }
  } finally {
    isPreviewing = false
  }
}

/** Shared by every place that shows the file, and so are its edits. */
const sessionOf = ({ file }: SourceLocation) =>
  [...state.files, ...inPanel].find(({ location }) => location.file === file)
    ?.session ??
  createSession({ file, onOpen: viewFile, onText: () => previewChanges(true) })

/** Each file has one tab, which jumps to the new line if it's already open. */
export function viewFile(location: SourceLocation) {
  const { files } = state
  const { file } = location
  const session = sessionOf(location)
  void session.show(location)
  if (files.some((open) => open.session === session)) {
    update({
      files: files.map((open) =>
        open.session === session ? { location, session } : open
      ),
    })
  } else addTab({ location, session })
  showFile(file)
  restoreFiles()
}

function addTab(file: OpenFile) {
  const { files, placements, activeFile } = state
  update({
    files: [...files, file],
    activeFile: activeFile ?? file.location.file,
    // Until the first file opens, the tree's button could be moved anywhere.
    placements:
      files.length > 0
        ? placements
        : { ...placements, code: codePlacement(placements.tree) },
  })
  previewChanges(true)
}

/** For the panel, until it's handed to `leaveFile`. */
export function enterFile(location: SourceLocation): OpenFile {
  const file = { location, session: sessionOf(location) }
  inPanel.add(file)
  previewChanges(true)
  return file
}

/** Unsaved edits stay in reach, in a tab of their own. */
export function leaveFile(file: OpenFile) {
  inPanel.delete(file)
  const { session } = file
  const isShown = [...state.files, ...inPanel].some(
    (open) => open.session === session
  )
  if (isShown) return
  if (session.getState().isDirty) addTab(file)
  else session.destroy()
}

/** The pointer may never leave code that's gone, so nothing stays outlined. */
export const showFile = (file: string) =>
  update({ activeFile: file, hovered: [] })

export const minimizeFiles = () => update({ isCodeOpen: false, hovered: [] })

export function restoreFiles() {
  update({ isCodeOpen: true, front: CODE })
  // A file's lines have to be known before the first edit moves them, and
  // nothing kept up with the page while every window was closed.
  void preload()
}

export const setHighlighting = (isHighlighting: boolean) =>
  update({ isHighlighting, hovered: [] })

/** Moves on to a neighbor. The window goes with its last file. */
export function closeFile(file: string) {
  const at = state.files.findIndex((open) => open.location.file === file)
  if (at === -1) return
  const { session } = state.files[at]
  const isInPanel = [...inPanel].some((open) => open.session === session)
  if (!isInPanel) session.destroy()
  else if (session.getState().isDirty) session.discard()
  const files = state.files.filter((_, i) => i !== at)
  const next = files[at] ?? files.at(-1)
  const isLast = files.length === 0
  update({
    files,
    activeFile:
      state.activeFile === file
        ? (next?.location.file ?? null)
        : state.activeFile,
    isCodeOpen: state.isCodeOpen && !isLast,
    isHighlighting: state.isHighlighting || isLast,
    hovered: [],
  })
}

export function bringToFront(id: WindowId) {
  if (state.front !== id) update({ front: id })
}

/** Returns where the button ends up, clear of the other one. */
export function moveWindow(
  id: WindowId,
  {
    dock,
    point,
    size = state.placements[id].size,
  }: Omit<Placement, "size"> & Partial<Placement>
) {
  const { files, placements } = state
  const isAlone = id === TREE && files.length === 0
  const other = placements[id === TREE ? CODE : TREE].dock
  const placement = {
    dock: isAlone ? dock : freeDock(dock, other),
    point,
    size,
  }
  savePlacement(id, placement)
  update({ placements: { ...placements, [id]: placement } })
  return placement.dock
}

/** Moves on to a neighbor, so pressing Delete again removes that one. */
export function removeNode(node: TreeNode) {
  const isSelected =
    state.selected && pathTo(state.selected).some(({ id }) => id === node.id)
  const siblings = node.parent?.children ?? state.tree?.nodes ?? []
  const at = siblings.indexOf(node)
  const next = siblings[at + 1] ?? siblings[at - 1] ?? node.parent
  remove(node)
  if (next && isSelected) void selectInTree(next)
  update({ hovered: [], changes: allChanges() })
}

/* Copying */

const MAX_HTML = 200

/** Changes can come from several nodes, or from one that's no longer selected. */
export function changesPrompt() {
  const edits: Change[] = []
  const previews: Change[] = []
  for (const change of state.changes) {
    if (
      change.kind === "state" ||
      change.kind === "loading" ||
      change.kind === "error"
    )
      previews.push(change)
    else edits.push(change)
  }

  const sections: string[] = []
  if (edits.length) {
    sections.push(
      "Implement these React Rework changes in the source code using the project's existing conventions.",
      ...describeTargets(edits)
    )
  }
  if (previews.length) {
    sections.push(
      "Reproduce these preview states for testing without making them permanent.",
      ...describeTargets(previews)
    )
  }
  return sections.join("\n\n")
}

function changedNode(change: Change) {
  const { tree } = state
  if (!tree) return null
  if (change.kind === "spacing") return nodeAt(tree, change.source.element)
  if ("jsx" in change) return tree.byId.get(change.jsx.id) ?? null
  const fiber = getFiberById(change.fiberId)
  return fiber && tree.closest.get(fiber)
}

function describeTargets(changes: Change[]) {
  const groups = new Map<string, string[]>()
  for (const change of changes) {
    const node = changedNode(change)
    const id = node?.id ?? change.id
    const lines = groups.get(id) ?? describeTarget(change, node)
    lines.push(`- ${describeChange(change)}`)
    groups.set(id, lines)
  }
  return [...groups.values()].map((lines) => lines.join("\n"))
}

function describeTarget(change: Change, node: TreeNode | null | undefined) {
  const location =
    ("jsx" in change ? locationOf(change.jsx.usage) : null) ??
    node?.location ??
    locationOf(node?.usage ?? null)
  const at = location
    ? ` at ${location.file}:${location.line}:${location.column}`
    : ""
  const lines = [`<${node?.name ?? change.component}>${at}`]
  if (!node) return lines

  const path = pathTo(node)
    .filter((at) => at === node || at.kind !== "element")
    .map(({ name }) => name)
  if (path.length > 1) lines.push(`In ${path.join(" > ")}`)

  const element = hostNodes(node).find((host) => host instanceof Element)
  if (element) {
    const copy = element.cloneNode() as Element
    // The inspector's temporary inline overrides aren't source code.
    if (change.kind === "spacing") copy.removeAttribute("style")
    const html = copy.outerHTML
    lines.push(html.length > MAX_HTML ? `${html.slice(0, MAX_HTML)}…` : html)
  }

  return lines
}

function describeChange(change: Change) {
  const { kind, component, label } = change
  if (kind === "spacing") {
    const { origin, instances } = change.source
    const rule = origin ? ` (${origin.label})` : ""
    const scope = instances ? ` across all ${instances.length} instances` : ""
    return `Change ${label}${rule} from ${change.from}px to ${change.to}px${scope}.`
  }
  if (kind === "loading") return "Suspense fallback is showing"
  if (kind === "error") return `${component} is showing its error UI`
  if (kind === "removed") return `Remove ${component}.`
  if (kind === "instances")
    return `Render ${change.to} instances of ${component}.`
  const text = (value: unknown) => JSON.stringify(value) ?? "not set"
  return `Change ${kind} ${label} from ${text(change.from)} to ${text(change.to)}.`
}
