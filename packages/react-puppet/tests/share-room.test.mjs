import assert from "node:assert/strict"
import test from "node:test"
import { shareRoom } from "../dist/ui/share-room.js"

test("sections get all they want when there's room", () => {
  assert.deepEqual(shareRoom([300, 36], 400), [300, 36])
})

test("low sections stay whole and the others split the rest", () => {
  assert.deepEqual(shareRoom([700, 36, 108, 220], 404), [130, 36, 108, 130])
})

test("one without a limit fills what's left, to the pixel", () => {
  assert.deepEqual(shareRoom([100, Infinity], 401), [100, 301])
  assert.deepEqual(shareRoom([Infinity, 700], 401), [201, 200])
})

test("nothing goes below zero", () => {
  assert.deepEqual(shareRoom([], 100), [])
  assert.deepEqual(shareRoom([50], 0), [0])
})
