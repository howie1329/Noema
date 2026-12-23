import assert from "node:assert/strict"
import test from "node:test"
import { readEditNotePart } from "./ai-edit"

for (const type of ["tool-editNote", "tool-edit_note"]) {
  test(type + " renders pending, failed and saved edit cards", () => {
    const card = (state: string) =>
      readEditNotePart(
        {
          type,
          state,
          toolCallId: "call",
          output: { editId: "saved" },
        } as never,
        0,
      )
    assert.equal(card("input-available")?.kind, "pending")
    assert.equal(card("output-error")?.kind, "failed")
    assert.deepEqual(card("output-available"), {
      kind: "edit",
      key: "call",
      editId: "saved",
    })
  })
}
