import assert from "node:assert/strict"
import { describe, it } from "node:test"

import type { UIMessage } from "ai"

import {
  explainProposalPrompt,
  readProposeNoteEditPart,
} from "./note-edit-proposal.ts"

function part(
  value: Record<string, unknown>,
): UIMessage["parts"][number] {
  return value as UIMessage["parts"][number]
}

describe("readProposeNoteEditPart", () => {
  it("ignores text parts", () => {
    assert.equal(
      readProposeNoteEditPart(part({ type: "text", text: "Hello" }), 0),
      null,
    )
  })

  it("reads a stored proposal id", () => {
    assert.deepEqual(
      readProposeNoteEditPart(
        part({
          type: "tool-proposeNoteEdit",
          toolCallId: "call_1",
          state: "output-available",
          output: { ok: true, proposalId: "noteEditProposals_1" },
        }),
        0,
      ),
      {
        kind: "proposal",
        key: "call_1",
        proposalId: "noteEditProposals_1",
      },
    )
  })

  it("treats a span error as a failed proposal", () => {
    assert.deepEqual(
      readProposeNoteEditPart(
        part({
          type: "tool-proposeNoteEdit",
          toolCallId: "call_2",
          state: "output-available",
          output: { ok: false, error: "ambiguous" },
        }),
        1,
      ),
      { kind: "failed", key: "call_2" },
    )
  })

  it("shows a pending card while the tool is still running", () => {
    assert.deepEqual(
      readProposeNoteEditPart(
        part({
          type: "tool-proposeNoteEdit",
          toolCallId: "call_3",
          state: "input-available",
        }),
        0,
      ),
      { kind: "pending", key: "call_3" },
    )
  })
})

describe("explainProposalPrompt", () => {
  it("asks for an explanation and forbids another proposal", () => {
    const prompt = explainProposalPrompt({
      reason: "Tighten the opening",
      oldText: "Hello there",
      newText: "Hello",
    })
    assert.match(prompt, /do not call proposeNoteEdit/i)
    assert.match(prompt, /Tighten the opening/)
    assert.match(prompt, /Hello there/)
    assert.match(prompt, /Hello/)
  })
})
