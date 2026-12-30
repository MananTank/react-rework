import { is } from "yuku/utils"
import type { Use } from "../protocol.ts"
import { writeClasses } from "./class-names.ts"
import {
  ANY,
  type Code,
  type Edit,
  meet,
  Mismatch,
  Refusal,
  type Place,
  type Route,
  type Site,
  snippetOf,
  spotOf,
} from "./code.ts"
import { keyOf, listsAround } from "./names.ts"
import { isKnown, read, UNKNOWN } from "./read.ts"
import { writeProp } from "./write.ts"

/**
 * What else changes along with these edits: everything that gets its value
 * from the same code. `together` has every edit that's made there, since those
 * places are meant to change.
 */
export function usesOf(
  edits: Edit[],
  together: Edit[],
  code: Code,
  previewed: Edit[] = []
): Use[] {
  const idOf = ({ file, node }: Place) => `${file.path}:${node.start}`
  const meant = new Set<string>()
  for (const { route } of [...together, ...previewed]) {
    for (const { node, scene } of route.names) {
      meant.add(idOf({ node, file: scene.file }))
    }
    for (const { element, file } of sitesUp(route, code)) {
      meant.add(idOf({ node: element.openingElement.name, file }))
    }
  }

  const uses = new Map<string, Use>()
  const add = (name: string, place: Place) => {
    const id = idOf(place)
    if (meant.has(id) || uses.has(id)) return
    uses.set(id, { name, place: spotOf(place.file, place.node.start) })
  }
  for (const edit of edits) {
    for (const name of edit.route.names) {
      for (const use of code.usesOf(name.binding)) {
        if (!meant.has(idOf(use)) && getsPart(use, name, edit, code)) {
          add(purposeOf(use), use)
        }
      }
    }
    const sites = sitesUp(edit.route, code)
    for (const [i, site] of sites.entries()) {
      const { file, element } = site
      for (const list of listsAround(element, file)) {
        const isOneItem = i === 0 && edit.route.lists.includes(list)
        const items = read(list, [], site, code)
        const isAlone = Array.isArray(items) && items.length < 2
        if (isOneItem || isAlone) continue
        // Several rendered items can share just one JSX location. Count
        // only previews of this edit that came through this same list.
        const covered = previewed.filter(
          (other) =>
            other.file === edit.file &&
            other.start === edit.start &&
            sitesUp(other.route, code).some((at) => at.element === element)
        )
        if (
          covered.length &&
          (!Array.isArray(items) || covered.length + 1 >= items.length)
        )
          continue
        add(`the rest of ${snippetOf(file, list)}`, { file, node: list })
      }
      if (i === 0) continue
      for (const use of usagesLike(site, code)) {
        if (
          !meant.has(idOf(use)) &&
          makes(use, sites.slice(0, i), edit, code)
        ) {
          add(purposeOf(use), use)
        }
      }
    }
  }
  return [...uses.values()]
}

/** The JSX that an edit is for, then that of each component it's in. */
function sitesUp({ start }: Route, code: Code): Site[] {
  if (!start) return []
  const sites = [start.site]
  for (let { component } = start.site; component?.jsx;) {
    try {
      const site = code.sceneOf(component.jsx)
      sites.push(site)
      component = site.component
    } catch (error) {
      if (error instanceof Refusal) break
      throw error
    }
  }
  return sites
}

/** Everywhere that the same component is used. */
function usagesLike({ element, file }: Site, code: Code): Place[] {
  const { name } = element.openingElement
  const isMember = is.JSXMemberExpression(name)
  const local = file.bindingOf(isMember ? name.object : name)
  const member = isMember ? name.property.name : null
  const declared = local && code.declarationOf(local, member)
  // An object can have more components than the one in `<Dialog.Title>`.
  if (!declared || (isMember && !declared.isMember)) return []
  return code
    .usesOf(declared.binding)
    .filter(({ file, node }) => is.JSXOpeningElement(file.parentOf(node)))
}

/** Whether a use of a component ends up at the same code as this one. */
function makes(use: Place, below: Site[], edit: Edit, code: Code) {
  const { start } = edit.route
  const element = use.file.parentOf(use.file.parentOf(use.node) ?? use.node)
  if (!start?.goal || !is.JSXElement(element)) return true

  let site: Site = { file: use.file, component: null, element, around: [] }
  for (const inside of below.toReversed()) {
    const props = propsOf(site, code)
    if (!props) return true
    site = { ...inside, component: { props, jsx: null } }
  }
  const { path, goal } = start
  const from = goal.from === undefined ? undefined : ANY
  return lands(() => writeProp(site, path, { from, to: goal.to }, code), edit)
}

/** Whether a change goes to the same code. When that can't be known, it may. */
function lands(change: () => Edit[], edit: Edit) {
  try {
    return change().some((other) => meet(other, edit))
  } catch (error) {
    if (error instanceof Mismatch) return false
    if (error instanceof Refusal) return true
    throw error
  }
}

/** The props that JSX gives, or null when some of them can't be known. */
function propsOf(site: Site, code: Code) {
  const { children, openingElement: open } = site.element
  const props: Record<string, unknown> = {}
  if (children.length > 0) props.children = UNKNOWN
  for (const attribute of open.attributes) {
    if (is.JSXSpreadAttribute(attribute)) {
      const spread = read(attribute.argument, [], site, code)
      if (!isKnown(spread)) return null
      Object.assign(props, spread)
      continue
    }
    const { name, value } = attribute
    if (!is.JSXIdentifier(name)) continue
    const inside = is.JSXExpressionContainer(value) ? value.expression : value
    props[name.name] = inside ? read(inside, [], site, code) : true
  }
  return props
}

/** Whether a use of a name can get the part of it that changes. */
function getsPart(
  { file, node }: Place,
  { path, scene }: Route["names"][number],
  edit: Edit,
  code: Code
) {
  const around =
    file === scene.file
      ? scene
      : { file, component: null, element: null, around: [] }
  let part = node
  for (const key of path) {
    const parent = file.parentOf(part)
    if (is.JSXMemberExpression(parent)) return false
    if (!is.MemberExpression(parent) || parent.object !== part) break
    const call = file.parentOf(parent)
    // A method like `.map()` gets to see all of it.
    if (is.CallExpression(call) && call.callee === parent) break
    const own = parent.computed
      ? read(parent.property, [], around, code)
      : keyOf(parent.property)
    if (isKnown(own) && String(own) !== String(key)) return false
    part = parent
  }

  const parent = file.parentOf(part)
  if (is.CallExpression(parent)) {
    const { callee } = parent
    if (callee === part) {
      const change = () =>
        writeClasses(parent, { from: ANY, to: "" }, around, code)
      return lands(change, edit)
    }
    const isKeys =
      is.StaticMemberExpression(callee) && callee.property.name === "keys"
    if (isKeys) return false
  }
  // React only compares this one, and never shows it.
  return ![...file.ancestors(part)].some(
    (each) => is.JSXAttribute(each) && each.name.name === "key"
  )
}

/** What a value is for, named after what it's closest to. */
function purposeOf({ file, node }: Place) {
  for (const around of file.ancestors(node)) {
    const parent = file.parentOf(around)
    if (is.JSXOpeningElement(around)) return `<${snippetOf(file, around.name)}>`
    if (is.JSXElement(around)) {
      return `<${snippetOf(file, around.openingElement.name)}>`
    }
    if (is.JSXAttribute(around)) return snippetOf(file, around.name)
    if (is.Property(around) && is.ObjectExpression(parent)) {
      const key = keyOf(around.key)
      if (key !== null) return key
    }
    if (is.VariableDeclarator(around)) return snippetOf(file, around.id)
    if (is.Function(around) && around.id) return around.id.name
  }
  return snippetOf(file, node)
}
