import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { serverBodySync } from "./note-body-sync.ts"

describe("serverBodySync", () => {
  it("ignores a body the editor already adopted", () => {
    assert.equal(
      serverBodySync({
        live: "Hello",
        snapshot: "Hello",
        serverBody: "Hello",
        lastSeen: "Hello",
      }),
      "ignore",
    )
  })

  it("leaves a save echo in place so the caret stays", () => {
    assert.equal(
      serverBodySync({
        live: "Hello there",
        snapshot: "Hello there",
        serverBody: "Hello there",
        lastSeen: "Hello",
      }),
      "echo",
    )
  })

  it("does not rebuild while the person is still typing", () => {
    assert.equal(
      serverBodySync({
        live: "Hello there!",
        snapshot: "Hello there",
        serverBody: "Hello there",
        lastSeen: "Hello",
      }),
      "ignore",
    )
  })

  it("adopts a body that arrived from somewhere else", () => {
    assert.equal(
      serverBodySync({
        live: "Hello",
        snapshot: "Hello",
        serverBody: "Hello\n\nA new ending",
        lastSeen: "Hello",
      }),
      "adopt",
    )
  })
})
