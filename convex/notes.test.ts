/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { describe, expect, it } from "vitest"

import { api } from "./_generated/api"
import { hasNoteContentChanged } from "./lib/note_writes"
import { findEmbedding } from "./lib/embedding_jobs"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])

async function setup() {
  const t = convexTest(schema, modules)
  const tokenIdentifier = "https://clerk.example|owner"
  const userId = await t.run((ctx) =>
    ctx.db.insert("users", { tokenIdentifier, clerkId: "owner" }),
  )
  const owner = t.withIdentity({ tokenIdentifier })
  const noteId = await owner.mutation(api.notes.create, {
    title: "Launch",
    body: "Alpha",
    type: " @Plan ",
    tags: [" Team ", "team", ""],
    status: "draft",
  })
  return { t, owner, userId, noteId }
}

describe("note writes", () => {
  it("compares only the exact title and Markdown body", () => {
    const note = { title: "Launch", body: "**Alpha**" }
    const moved = {
      ...note,
      tags: ["team"],
      type: "Plan",
      status: "done",
      projectId: "folder",
      sidebarOrder: 2,
      updatedAt: 3,
    }
    expect(hasNoteContentChanged(note, { ...note })).toBe(false)
    expect(hasNoteContentChanged(note, moved)).toBe(false)
    expect(hasNoteContentChanged(note, { ...note, title: "launch" })).toBe(true)
    expect(hasNoteContentChanged(note, { ...note, body: "**Alpha** " })).toBe(
      true,
    )
  })

  it("normalizes, preserves and clears optional fields, then deletes", async () => {
    const { owner, noteId } = await setup()
    const read = () => owner.query(api.notes.get, { noteId })
    const metadata = { type: "Plan", tags: ["team"], status: "draft" }
    expect(await read()).toMatchObject({ ...metadata, body: "Alpha" })
    await owner.mutation(api.notes.update, { noteId, body: "Beta" })
    expect(await read()).toMatchObject({
      ...metadata,
      title: "Launch",
      body: "Beta",
    })
    await owner.mutation(api.notes.update, {
      noteId,
      type: null,
      tags: [],
      status: null,
    })
    const cleared = await read()
    expect(cleared).toMatchObject({ body: "Beta" })
    for (const key of Object.keys(metadata))
      expect(cleared).not.toHaveProperty(key)
    await owner.mutation(api.notes.remove, { noteId })
    expect(await read()).toBeNull()
  })

  it("rejects another user's edits and deletion", async () => {
    const { t, owner, noteId } = await setup()
    const tokenIdentifier = "https://clerk.example|other"
    await t.run((ctx) =>
      ctx.db.insert("users", { tokenIdentifier, clerkId: "other" }),
    )
    const other = t.withIdentity({ tokenIdentifier })
    await expect(
      other.mutation(api.notes.update, { noteId, title: "X" }),
    ).rejects.toThrow("Note not found")
    await expect(other.mutation(api.notes.remove, { noteId })).rejects.toThrow(
      "Note not found",
    )
    expect(await owner.query(api.notes.get, { noteId })).toMatchObject({
      title: "Launch",
    })
  })

  it.each(["accepted", "stale"] as const)(
    "handles a %s proposal",
    async (status) => {
      const { t, owner, userId, noteId } = await setup()
      const chatId = await t.run((ctx) =>
        ctx.db.insert("chats", {
          userId,
          noteId,
          title: "Chat",
          pinned: false,
          modelId: "test",
          updatedAt: 1,
        }),
      )
      const result = await owner.mutation(api.noteEditProposals.create, {
        chatId,
        messageUiId: "message",
        toolCallId: "call",
        oldText: "Alpha",
        newText: "Beta",
        reason: "Rename",
      })
      if (!result.ok) throw new Error("Proposal creation failed")
      const args = { proposalId: result.proposalId }
      if (status === "stale") {
        await owner.mutation(api.notes.update, { noteId, body: "Manual" })
      }
      const before = await t.run((ctx) => findEmbedding(ctx, noteId))
      expect(await owner.mutation(api.noteEditProposals.accept, args)).toEqual({
        status,
      })
      const after = await t.run((ctx) => findEmbedding(ctx, noteId))
      expect(after?.status).toBe("pending")
      expect(after?._id === before?._id).toBe(status === "stale")
      expect(await owner.query(api.noteEditProposals.get, args)).toMatchObject({
        status,
      })
      expect(await owner.query(api.notes.get, { noteId })).toMatchObject({
        body: status === "accepted" ? "Beta" : "Manual",
        tags: ["team"],
      })
    },
  )
})

it("appends Markdown without replacing concurrent additions or properties", async () => {
  const { owner, noteId, t } = await setup()
  await Promise.all(["**One**", "## Two"].map(markdown =>
    owner.mutation(api.notes.appendMarkdown, { noteId, markdown }),
  ))
  const note = await owner.query(api.notes.get, { noteId })
  expect(note?.body.split("\n\n").sort()).toEqual(["Alpha", "**One**", "## Two"].sort())
  expect(note?.title).toBe("Launch")
  expect(note?.status).toBe("draft")
  const tokenIdentifier = "https://clerk.example|other"
  await t.run(ctx => ctx.db.insert("users", {tokenIdentifier,clerkId:"other"}))
  await expect(t.withIdentity({tokenIdentifier}).mutation(api.notes.appendMarkdown, {noteId,markdown:"No"})).rejects.toThrow()
  await expect(owner.mutation(api.notes.appendMarkdown, {noteId,markdown:" "})).rejects.toThrow()
})
