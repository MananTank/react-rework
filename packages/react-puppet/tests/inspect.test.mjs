import assert from "node:assert/strict"
import test from "node:test"
import { createElement, lazy } from "react"
import { readDetails } from "../dist/engine/inspect.js"

function propsOf(memoizedProps) {
  const fiber = { tag: 5, type: "article", memoizedProps }
  return readDetails({ kind: "element", fibers: [fiber] }).props
}

test("React children expose no wrapper fields or child list summaries", () => {
  const child = {
    $$typeof: Symbol.for("react.lazy"),
    _store: { validated: 1 },
    _debugInfo: [],
    get _payload() {
      throw new Error("Inspecting props should not read a lazy payload")
    },
  }
  assert.deepEqual(propsOf({ children: [child, child] }), [])
  assert.deepEqual(propsOf({ children: Array(10).fill(child) }), [])
  assert.deepEqual(propsOf({ children: createElement("span") }), [])
})

test("editable children keep their original indices alongside JSX and lazy nodes", () => {
  const children = [createElement("b"), "Title", lazy(() => {}), 12]
  const fields = propsOf({ children })
  assert.deepEqual(
    fields.map(({ label, type, value }) => [label, type, value]),
    [
      ["children.1", "string", "Title"],
      ["children.3", "number", 12],
    ]
  )
})

test("named JSX props and app data stay visible while nested React records are skipped", () => {
  const fields = propsOf({
    icon: createElement("svg"),
    data: {
      store: { validated: 1 },
      payload: "ready",
      $$typeof: "app",
      overlay: { $$typeof: Symbol.for("react.portal"), children: "Hidden" },
    },
  })
  assert.deepEqual(
    fields.map(({ label }) => label),
    ["data.store.validated", "data.payload", "data.$$typeof", "icon"]
  )
})
