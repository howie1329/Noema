import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  initialQuietSaveState,
  reduceQuietSave,
  type QuietSaveState,
} from "./quiet-save-status.ts"

function status(
  state: QuietSaveState,
  next: "saving" | "saved" | "error" | null,
) {
  return reduceQuietSave(state, { type: "status", status: next })
}

describe("reduceQuietSave", () => {
  it("keeps a fast save off the tab", () => {
    const saving = status(initialQuietSaveState, "saving")
    assert.deepEqual(saving, initialQuietSaveState)
    assert.deepEqual(status(saving, "saved"), initialQuietSaveState)
  })

  it("whispers Saved only after a slow save was shown", () => {
    const shown = reduceQuietSave(initialQuietSaveState, {
      type: "reveal",
      status: "saving",
    })
    assert.equal(shown.view, "saving")
    assert.equal(shown.announced, true)
    const saved = status(shown, "saved")
    assert.equal(saved.view, "saved")
    assert.deepEqual(
      reduceQuietSave(saved, { type: "dismiss-saved" }),
      initialQuietSaveState,
    )
  })

  it("ignores a late reveal after the save already finished", () => {
    const revealed = reduceQuietSave(initialQuietSaveState, {
      type: "reveal",
      status: "saved",
    })
    assert.deepEqual(revealed, initialQuietSaveState)
  })

  it("keeps a failed save visible until the next attempt", () => {
    const failed = status(initialQuietSaveState, "error")
    assert.equal(failed.view, "error")
    const retry = status(failed, "saving")
    assert.equal(retry.view, "hidden")
  })

  it("does not hide Saved while a dismiss races a new save", () => {
    const saving = reduceQuietSave(
      { view: "saved", announced: false },
      { type: "status", status: "saving" },
    )
    assert.equal(saving.view, "hidden")
    assert.deepEqual(
      reduceQuietSave(saving, { type: "dismiss-saved" }),
      saving,
    )
  })
})
