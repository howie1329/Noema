import assert from "node:assert/strict"
import { describe, it } from "node:test"

import type { Doc, Id } from "@convex/_generated/dataModel"

import {
  sidebarActiveChatId,
  stagingNoteIdForChat,
} from "./panel-chat.ts"

function chat(partial: {
  _id: string
  noteId?: string
}): Doc<"chats"> {
  return {
    _id: partial._id as Id<"chats">,
    _creationTime: 0,
    userId: "users_1" as Id<"users">,
    title: "Chat",
    pinned: false,
    modelId: "openai/gpt-4.1-mini",
    noteId: partial.noteId as Id<"notes"> | undefined,
    updatedAt: 0,
  }
}

describe("stagingNoteIdForChat", () => {
  it("returns noteId when the note exists in the workspace map", () => {
    const noteId = "notes_1"
    const result = stagingNoteIdForChat(chat({ _id: "chats_1", noteId }), {
      [noteId]: "Edges schema",
    })
    assert.equal(result, noteId)
  })

  it("returns null when chat has no noteId", () => {
    const result = stagingNoteIdForChat(chat({ _id: "chats_1" }), {
      notes_1: "Edges schema",
    })
    assert.equal(result, null)
  })

  it("returns null when noteId is missing from the workspace map", () => {
    const result = stagingNoteIdForChat(
      chat({ _id: "chats_1", noteId: "notes_missing" }),
      { notes_1: "Edges schema" },
    )
    assert.equal(result, null)
  })

  it("returns null when chat is undefined", () => {
    assert.equal(stagingNoteIdForChat(undefined, { notes_1: "X" }), null)
  })
})

describe("sidebarActiveChatId", () => {
  it("prefers the panel chat when present", () => {
    assert.equal(
      sidebarActiveChatId("chats_panel" as Id<"chats">, "chats_main" as Id<"chats">),
      "chats_panel",
    )
  })

  it("falls back to the main-focused chat", () => {
    assert.equal(
      sidebarActiveChatId(null, "chats_main" as Id<"chats">),
      "chats_main",
    )
  })

  it("returns null when neither is set", () => {
    assert.equal(sidebarActiveChatId(null, null), null)
  })
})