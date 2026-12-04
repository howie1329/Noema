import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  NOTE_EDIT_SPAN_MAX,
  applyNoteSpan,
} from "../../../../convex/lib/apply_note_span.ts"

describe("applyNoteSpan", () => {
  it("replaces one unique span", () => {
    const result = applyNoteSpan("alpha beta gamma", "beta", "BETA")
    assert.deepEqual(result, { status: "applied", body: "alpha BETA gamma" })
  })

  it("appends when oldText is empty", () => {
    assert.deepEqual(applyNoteSpan("", "", "Hello"), {
      status: "applied",
      body: "Hello",
    })
    assert.deepEqual(applyNoteSpan("Keep", "", "More"), {
      status: "applied",
      body: "Keep\n\nMore",
    })
    assert.deepEqual(applyNoteSpan("Keep\n", "", "More"), {
      status: "applied",
      body: "Keep\n\nMore",
    })
  })

  it("deletes a unique span when newText is empty", () => {
    assert.deepEqual(applyNoteSpan("alpha beta gamma", " beta", ""), {
      status: "applied",
      body: "alpha gamma",
    })
  })

  it("returns missing when the span is absent", () => {
    assert.deepEqual(applyNoteSpan("alpha", "beta", "BETA"), {
      status: "missing",
    })
  })

  it("returns ambiguous when the span occurs more than once", () => {
    assert.deepEqual(applyNoteSpan("cat and cat", "cat", "dog"), {
      status: "ambiguous",
    })
  })

  it("returns empty when both sides are empty", () => {
    assert.deepEqual(applyNoteSpan("alpha", "", ""), { status: "empty" })
  })

  it("returns too_long when a span exceeds the cap", () => {
    const huge = "x".repeat(NOTE_EDIT_SPAN_MAX + 1)
    assert.deepEqual(applyNoteSpan("alpha", huge, "b"), { status: "too_long" })
    assert.deepEqual(applyNoteSpan("alpha", "a", huge), { status: "too_long" })
  })
})
