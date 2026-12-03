import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  clearStagedField,
  commitStagePatch,
  dismissStage,
  displayedStatus,
  displayedTags,
  displayedType,
  isStageEmpty,
  stageAgentField,
  STATUS_NONE,
} from "./note-property-stage.ts"

describe("note property staging", () => {
  it("keeps agent edits in local stage instead of a commit patch until accept", () => {
    let stage = stageAgentField({}, "type", "decision")
    stage = stageAgentField(stage, "status", "active")
    stage = stageAgentField(stage, "tags", ["AI", " ai ", "Beta"])
    assert.equal(isStageEmpty(stage), false)
    assert.deepEqual(commitStagePatch(stage), {
      type: "decision",
      status: "active",
      tags: ["ai", "beta"],
    })
  })

  it("treats an empty agent type as a clear", () => {
    const stage = stageAgentField({ type: "decision" }, "type", "")
    assert.deepEqual(commitStagePatch(stage), { type: null })
    assert.equal(displayedType(stage, "decision"), "")
  })

  it("maps None status to a null commit", () => {
    const stage = stageAgentField({}, "status", STATUS_NONE)
    assert.deepEqual(commitStagePatch(stage), { status: null })
    assert.equal(displayedStatus("draft", stage), STATUS_NONE)
  })

  it("clears one staged field after a human save", () => {
    const stage = clearStagedField(
      { type: "decision", status: "active" },
      "type",
    )
    assert.equal(stage.type, undefined)
    assert.equal(stage.status, "active")
  })

  it("dismiss drops every staged field", () => {
    const stage = dismissStage()
    assert.equal(isStageEmpty(stage), true)
    assert.deepEqual(commitStagePatch(stage), {})
  })

  it("shows committed values when nothing is staged", () => {
    assert.equal(displayedType({}, "meeting"), "meeting")
    assert.equal(displayedStatus("done", {}), "done")
    assert.deepEqual(displayedTags(["inbox"], {}), ["inbox"])
  })
})
