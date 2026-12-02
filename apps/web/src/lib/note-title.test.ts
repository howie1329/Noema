import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  AI_TITLE_MIN_BODY_CHARS,
  heuristicNoteTitle,
  shouldRequestAiTitle,
} from "./note-title.ts"

describe("heuristicNoteTitle", () => {
  it("uses first non-empty line", () => {
    assert.equal(
      heuristicNoteTitle("# Bill splitter\n\nBody text"),
      "Bill splitter",
    )
  })

  it("returns Untitled when body is empty", () => {
    assert.equal(heuristicNoteTitle("  \n  "), "Untitled")
  })
})

describe("shouldRequestAiTitle", () => {
  it("requires 80 body chars and no user title", () => {
    const body = "a".repeat(AI_TITLE_MIN_BODY_CHARS)
    assert.equal(
      shouldRequestAiTitle({
        title: "",
        body,
        userEditedTitle: false,
        aiTitleAttempted: false,
      }),
      true,
    )
    assert.equal(
      shouldRequestAiTitle({
        title: "",
        body: "short",
        userEditedTitle: false,
        aiTitleAttempted: false,
      }),
      false,
    )
    assert.equal(
      shouldRequestAiTitle({
        title: "My title",
        body,
        userEditedTitle: true,
        aiTitleAttempted: false,
      }),
      false,
    )
    assert.equal(
      shouldRequestAiTitle({
        title: "",
        body,
        userEditedTitle: false,
        aiTitleAttempted: true,
      }),
      false,
    )
  })
})