import assert from "node:assert/strict"
import test from "node:test"
import { flushOpenNoteEditor, trackClosingSave } from "./open-note-editor"

test("appending waits for the closing note's last save without blocking other notes", async () => {
  let resolveFirst!: () => void
  const first = new Promise<void>((resolve) => {
    resolveFirst = resolve
  })
  let resolveLast!: () => void
  const last = new Promise<void>((resolve) => {
    resolveLast = resolve
  })
  trackClosingSave("source", first)
  trackClosingSave("source", last)
  resolveFirst()
  await flushOpenNoteEditor("other")
  let finished = false
  const flush = flushOpenNoteEditor("source").then(() => {
    finished = true
  })
  await flushOpenNoteEditor("other")
  assert.equal(finished, false)
  resolveLast()
  await flush
  assert.equal(finished, true)
})
