import assert from "node:assert/strict"
import { test } from "node:test"
import { empty, reduce } from "./session.ts"

const start = reduce(reduce(empty, { type: "draft", text: "hello" }), {
  type: "start",
})
const partial = reduce(start, { type: "delta", text: "hi" })
test("streaming commits exactly one response and ignores late chunks", () => {
  assert.equal(reduce(partial, { type: "start" }), partial)
  const done = reduce(partial, {
    type: "complete",
    metrics: { first: 30, tokens: 1, rate: 0, prompt: 10 },
  })
  assert.deepEqual(
    done.turns.map((t) => t.content),
    ["hello", "hi"],
  )
  assert.equal(reduce(done, { type: "delta", text: "late" }), done)
})
test("cancel and overflow restore the draft without retaining partial output", () => {
  for (const type of ["stop", "overflow"] as const) {
    const next = reduce(partial, { type })
    assert.equal(next.draft, "hello")
    assert.deepEqual(next.turns, [])
    assert.equal(next.pending, null)
  }
})
test("reset discards drafts and partial replies", () => {
  assert.deepEqual(reduce(partial, { type: "reset" }), empty)
})
