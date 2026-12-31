import assert from "node:assert/strict"
import test from "node:test"
import { trimEdit } from "../dist/engine/code-preview.js"

const trim = (text, from, to, insert) => trimEdit(text, { from, to, insert })

test("an edit keeps only what differs", () => {
  const text = `<p className="flex px-3 py-2" />`
  const from = text.indexOf("flex")
  const to = text.indexOf(`" />`)
  const {
    from: start,
    to: end,
    insert,
  } = trim(text, from, to, "flex px-5 py-2")
  assert.equal(text.slice(start, end), "3")
  assert.equal(insert, "5")
})

test("added and removed text aren't counted twice", () => {
  assert.deepEqual(trim("aa", 0, 2, "aaa"), { from: 0, to: 0, insert: "a" })
  assert.deepEqual(trim("aaa", 0, 3, "aa"), { from: 0, to: 1, insert: "" })
  assert.deepEqual(trim("abc", 1, 1, "x"), { from: 1, to: 1, insert: "x" })
})
