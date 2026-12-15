import assert from "node:assert/strict"
import test from "node:test"
import {
  registerOpenNote,
  requestNoteHistory,
  requestOpenNote,
} from "./open-note-focus.ts"

test("history from an edit opens the target note with the history panel", () => {
  const opens: unknown[] = []
  registerOpenNote((noteId, mode) => opens.push([noteId, mode]))
  try {
    requestNoteHistory("edited")
    requestOpenNote("other")
    assert.deepEqual(opens, [
      ["edited", "history"],
      ["other", undefined],
    ])
  } finally {
    registerOpenNote(null)
  }
})
