import assert from "node:assert/strict"
import test from "node:test"
import { spacingWrites } from "../dist/engine/spacing/save.js"
import { planChanges } from "../dist/server/changes/plan.js"

function change(property, to, utility, initial, options) {
  const origin = utility && {
    label: utility,
    utility: true,
    detail: "calc(var(--spacing) * 2)",
  }
  return { source: { property, origin, initial, ...options }, to }
}

// Exercise the same AST planner as the file server, without touching disk.
function save(text, props, changes, options = {}) {
  const file = "page.tsx"
  const jsx = {
    file,
    start: text.indexOf("<div"),
    tag: "div",
    owner: null,
    around: [],
  }
  const writes = spacingWrites(changes, props)
  assert.ok(Array.isArray(writes))
  const request = { id: "test", kind: "spacing", only: null, jsx, writes }
  const plan = planChanges(
    {
      changes: [request],
      locked: {},
      confirmed: [],
      ...options,
    },
    {
      read: () => ({ text, version: "a" }),
      find: () => null,
      list: () => [file],
    }
  )
  const edits = plan.files[file]?.edits ?? []
  for (const { from, to, insert } of edits.toReversed())
    text = text.slice(0, from) + insert + text.slice(to)
  return { text, result: plan.results.test }
}

test("saves both grid axes in one className with responsive and important modifiers", () => {
  const className = "grid sm:gap-x-6 gap-y-3!"
  const { text } = save(
    `const grid = <div className="${className}" />`,
    { className },
    [
      change("column-gap", 20, "sm:gap-x-6", 24),
      change("row-gap", 13, "gap-y-3!", 12),
    ]
  )
  assert.match(text, /grid sm:gap-x-5 gap-y-\[13px\]!/)
})

test("retains the other axis of a gap and the other sides of padding", () => {
  const className = "flex gap-4 px-3"
  const { text } = save(
    `const row = <div className={cn("flex gap-4", "px-3")} />`,
    { className },
    [
      change("column-gap", 17, "gap-4", 16),
      change("padding-left", 8, "px-3", 12),
    ]
  )
  assert.match(text, /gap-4 gap-x-\[17px\]/)
  assert.match(text, /px-3 pl-2/)
})

test("keeps JSX expressions and string-valued pixel styles", () => {
  const { text } = save(
    'const row = <div style={{ color: theme.ink, paddingLeft: "12px" }} />',
    { style: { color: "red", paddingLeft: "12px" } },
    [change("padding-left", 25), change("margin-top", 8)]
  )
  assert.match(text, /color: theme.ink, paddingLeft: "25px", marginTop: 8/)
})

test("groups declarations for distributed gaps and fixed flex spacers", () => {
  const row = save(
    'const row = <div className="layout" />',
    { className: "layout" },
    [change("column-gap", 16, null, 40, { distribution: "justify-content" })]
  )
  assert.match(
    row.text,
    /style=\{\{ justifyContent: "start", columnGap: 16 \}\}/
  )
  const spacer = save("const spacer = <div style={{}} />", { style: {} }, [
    change("width", 24, null, 90, { freezeFlex: true }),
  ])
  assert.match(
    spacer.text,
    /flexGrow: 0, flexShrink: 0, flexBasis: "auto", width: 24/
  )
})

test("shared JSX waits for confirmation", () => {
  const before =
    'const list = ["a","b"].map(label => <div className="mt-2">{label}</div>)'
  const args = [
    before,
    { className: "mt-2" },
    [change("margin-top", 16, "mt-2", 8)],
  ]
  const pending = save(...args)
  assert.ok(pending.result.uses.length)
  assert.equal(pending.text, before)
  const confirmed = save(...args, { confirmed: ["test"] })
  assert.match(confirmed.text, /mt-4/)
})

test("refuses a locked file or a stale style without writing the other edits", () => {
  const before =
    'const row = <div className="mt-2" style={{ paddingLeft: 10 }} />'
  const changes = [
    change("margin-top", 12, "mt-2", 8),
    change("padding-left", 18),
  ]
  for (const [paddingLeft, locked] of [
    [10, { "page.tsx": "Save the open file first." }],
    [17, {}],
  ]) {
    const { result, text } = save(
      before,
      { className: "mt-2", style: { paddingLeft } },
      changes,
      { locked }
    )
    assert.ok(result.problem)
    assert.equal(text, before)
  }
})

test("refuses a stale utility and an important stylesheet rule", () => {
  assert.equal(
    typeof spacingWrites([change("margin-top", 12, "mt-2", 8)], {
      className: "mt-4",
    }),
    "string"
  )
  const custom = change("margin-top", 12)
  custom.source.origin = { important: true }
  assert.match(spacingWrites([custom], {}), /!important/)
})

function planSpacing(text, request) {
  return planChanges(
    { changes: [], confirmed: [], locked: {}, ...request },
    {
      read: () => ({ text, version: "v1" }),
      find: () => null,
      list: () => ["page.tsx"],
    }
  )
}

const site = (start, owner = null, tag = "div") => ({
  file: "page.tsx",
  start,
  tag,
  owner,
  around: [],
})

const padding = (jsx) => ({
  jsx,
  writes: [{ path: ["className"], from: "pl-2", to: "pl-3" }],
})

test("preview compares actual writes, including shared constants and separate identical utilities", () => {
  const text =
    'const pad = "pl-2"; const page = <><div className={pad}/><div className="pl-2"/><div className={pad}/></>'
  const preview = [...text.matchAll(/<div/g)].map(({ index }) =>
    padding(site(index))
  )
  const match = planSpacing(text, { preview })
  assert.deepEqual(match.matches, [2])
  assert.deepEqual(match.files, {})
  const request = { id: "pad", kind: "spacing", only: null, ...preview[0] }
  const save = (...previewed) =>
    planSpacing(text, { changes: [{ ...request, previewed }] })
  assert.ok(save(preview[1]).results.pad.uses.length)
  const plan = save(preview[2])
  assert.equal(plan.files["page.tsx"].edits.length, 1)
  assert.ok(plan.results.pad.places.length)
})

test("only fully previewed lists skip confirmation, and the source is written once", () => {
  const text =
    'const list = ["a","b","c"].map(label => <div className="pl-2">{label}</div>)'
  const start = text.indexOf("<div")
  const rows = [0, 1, 2].map((index) =>
    padding({ ...site(start), around: [{ start, index }] })
  )
  const save = (previewed) =>
    planSpacing(text, {
      changes: [
        { ...rows[0], id: "pad", kind: "spacing", only: null, previewed },
      ],
    })
  assert.deepEqual(planSpacing(text, { preview: rows }).matches, [1, 2])
  assert.ok(save([rows[1]]).results.pad.uses.length)
  const plan = save(rows.slice(1))
  assert.equal(plan.files["page.tsx"].edits.length, 1)
  assert.equal(plan.files["page.tsx"].edits[0].insert, "pl-3")
})

test("a component used outside the preview still needs confirmation", () => {
  const text =
    'function Row(){ return <div className="pl-2"/> } const page = <><Row/><Row/><Row/></>'
  const rows = [...text.matchAll(/<Row/g)].map(({ index }) =>
    padding(
      site(text.indexOf("<div"), {
        props: {},
        jsx: site(index, null, null),
      })
    )
  )
  const save = (previewed) =>
    planSpacing(text, {
      changes: [
        { ...rows[0], id: "pad", kind: "spacing", only: null, previewed },
      ],
    })
  assert.equal(save([rows[1]]).results.pad.uses.length, 1)
  assert.equal(save(rows.slice(1)).files["page.tsx"].edits.length, 1)
})

test("equal prop values passed at different call sites stay independent", () => {
  const text =
    'function Row({pad}){return <div className={pad}/>} const page = <><Row pad="pl-2"/><Row pad="pl-2"/></>'
  const preview = [...text.matchAll(/<Row/g)].map(({ index }) =>
    padding(
      site(text.indexOf("<div"), {
        props: { pad: "pl-2" },
        jsx: site(index, null, null),
      })
    )
  )
  assert.deepEqual(planSpacing(text, { preview }).matches, [])
})
