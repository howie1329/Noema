import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { agentAllowDecision } from "./ui-sdk-agent-policy.ts"

describe("agentAllowDecision", () => {
  it("refuses the composer token input even without confirm", () => {
    assert.equal(
      agentAllowDecision({ component: "token-input", label: "Message" }),
      "refuse",
    )
  })

  it("refuses a control named Message", () => {
    assert.equal(
      agentAllowDecision({ component: "input", label: "Message" }),
      "refuse",
    )
  })

  it("requires a person for data-agent-confirm steps", () => {
    assert.equal(
      agentAllowDecision({
        component: "button",
        label: "Accept",
        confirm: "Commit the proposed note properties",
      }),
      "confirm",
    )
  })

  it("allows ordinary on-screen property edits", () => {
    assert.equal(
      agentAllowDecision({ component: "input", label: "Note type" }),
      "allow",
    )
  })
})
