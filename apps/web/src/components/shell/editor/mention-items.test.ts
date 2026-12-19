import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { buildMentionMenu } from "./mention-items.ts"

describe("mention menu", () => {
  it("offers Ask Noema first and creates a note only when nothing matches", () => {
    assert.deepEqual(buildMentionMenu("", []), [{ type: "ask", title: "Ask Noema" }])
    assert.equal(buildMentionMenu("no", [])[0]?.type, "ask")
    assert.deepEqual(
      buildMentionMenu("plan", [
        { id: "n1", kind: "note", title: "Plan", folder: "Launch" },
      ]),
      [{ type: "item", id: "n1", kind: "note", title: "Plan", folder: "Launch" }],
    )
    assert.deepEqual(buildMentionMenu("plan", []), [
      { type: "create", title: "plan" },
    ])
  })
})
