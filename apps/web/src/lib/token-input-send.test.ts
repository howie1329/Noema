import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { payloadFromTokenValue } from "./token-input-send.ts"

describe("payloadFromTokenValue", () => {
  it("joins plain text and trims", () => {
    assert.deepEqual(payloadFromTokenValue(["  Explain ", "routes  "]), {
      text: "Explain routes",
      files: undefined,
      mentionIds: [],
    })
  })

  it("includes note labels in text and collects mention ids", () => {
    assert.deepEqual(
      payloadFromTokenValue([
        "Summarize ",
        { type: "note", value: "notes_1", label: "Routes" },
      ]),
      {
        text: "Summarize Routes",
        files: undefined,
        mentionIds: ["notes_1"],
      },
    )
  })

  it("maps file tokens with File data to files and keeps the visible label", () => {
    const file = new File(["hello"], "routes.ts", { type: "text/plain" })
    const payload = payloadFromTokenValue([
      "Explain ",
      { type: "file", value: "routes.ts", label: "routes.ts", data: { file } },
    ])
    assert.equal(payload.text, "Explain routes.ts")
    assert.equal(payload.mentionIds.length, 0)
    assert.ok(payload.files)
    assert.equal(payload.files.length, 1)
    assert.equal(payload.files[0], file)
  })

  it("skips file tokens without a File object", () => {
    assert.deepEqual(
      payloadFromTokenValue([
        {
          type: "file",
          value: "missing.txt",
          label: "missing.txt",
        },
      ]),
      {
        text: "missing.txt",
        files: undefined,
        mentionIds: [],
      },
    )
  })
})
