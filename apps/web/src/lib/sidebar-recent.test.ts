import assert from "node:assert/strict"
import { describe, it } from "node:test"

import type { Doc } from "@convex/_generated/dataModel"

import { recentByUpdatedAt, recentChats, recentNotes } from "./sidebar-recent.ts"

function note(id: string, updatedAt: number): Doc<"notes"> {
  return {
    _id: id as Doc<"notes">["_id"],
    _creationTime: 0,
    userId: "users_1" as Doc<"notes">["userId"],
    title: id,
    body: "",
    updatedAt,
  }
}

describe("recentByUpdatedAt", () => {
  it("sorts descending and caps at limit", () => {
    const items = [
      { updatedAt: 1 },
      { updatedAt: 3 },
      { updatedAt: 2 },
    ]
    assert.deepEqual(recentByUpdatedAt(items, 2), [
      { updatedAt: 3 },
      { updatedAt: 2 },
    ])
  })
})

describe("recentNotes", () => {
  it("returns up to eight notes by updatedAt", () => {
    const notes = [note("a", 1), note("b", 5), note("c", 3)]
    const result = recentNotes(notes)
    assert.equal(result[0]?._id, "b")
    assert.equal(result[1]?._id, "c")
    assert.equal(result[2]?._id, "a")
  })
})

describe("recentChats", () => {
  it("returns chats ordered by updatedAt", () => {
    const chats = [
      {
        _id: "chats_1" as Doc<"chats">["_id"],
        _creationTime: 0,
        userId: "users_1" as Doc<"chats">["userId"],
        title: "Old",
        pinned: false,
        modelId: "openai/gpt-4.1-mini",
        updatedAt: 1,
      },
      {
        _id: "chats_2" as Doc<"chats">["_id"],
        _creationTime: 0,
        userId: "users_1" as Doc<"chats">["userId"],
        title: "New",
        pinned: false,
        modelId: "openai/gpt-4.1-mini",
        updatedAt: 9,
      },
    ]
    assert.equal(recentChats(chats)[0]?._id, "chats_2")
  })
})