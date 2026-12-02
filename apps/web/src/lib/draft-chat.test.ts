import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
  createDraftChatSession,
  draftChatTabTitle,
  isDraftChatEmpty,
  isDraftChatId,
  DRAFT_CHAT_PREFIX,
} from "./draft-chat.ts"

describe("isDraftChatId", () => {
  it("matches draft-chat prefix", () => {
    assert.equal(isDraftChatId(`${DRAFT_CHAT_PREFIX}abc`), true)
    assert.equal(isDraftChatId("draft:note"), false)
    assert.equal(isDraftChatId("jh7abc"), false)
  })
})

describe("createDraftChatSession", () => {
  it("starts unpromoted", () => {
    const session = createDraftChatSession()
    assert.equal(isDraftChatEmpty(session), true)
    assert.match(session.draftId, new RegExp(`^${DRAFT_CHAT_PREFIX}`))
  })
})

describe("draftChatTabTitle", () => {
  it("returns New chat", () => {
    assert.equal(draftChatTabTitle(), "New chat")
  })
})