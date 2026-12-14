/// <reference types="vite/client" />
import { convexTest } from "convex-test"
import { describe, expect, it } from "vitest"

import { api } from "./_generated/api"
import { findEmbedding } from "./lib/embedding_jobs"
import schema from "./schema"

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"])
const tokenIdentifier = "https://clerk.example|user_ai_edit"

function authed() {
  const t = convexTest(schema, modules)
  return {
    t,
    asUser: t.withIdentity({ tokenIdentifier }),
  }
}

async function seedNote(
  t: ReturnType<typeof convexTest>,
  body = "Alpha\n\nBeta",
  title = "Launch",
) {
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      tokenIdentifier,
      clerkId: "user_ai_edit",
    })
    const noteId = await ctx.db.insert("notes", {
      userId,
      title,
      body,
      updatedAt: 1,
    })
    return { userId, noteId }
  })
}

describe("aiEdits", () => {
  it("applyFromClient snapshots the pre and post bodies in one mutation", async () => {
    const { t, asUser } = authed()
    const { noteId } = await seedNote(t)
    const created = await asUser.mutation(api.aiEdits.create, {
      noteId,
      origin: "chat",
      edits: [{ oldMarkdown: "Alpha", newMarkdown: "Gamma" }],
      reason: "Rename the opening",
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    const applied = await asUser.mutation(api.aiEdits.applyFromClient, {
      editId: created.editId,
      body: "Gamma\n\nBeta",
    })
    expect(applied).toEqual({ status: "applied" })

    const note = await asUser.query(api.notes.get, { noteId })
    expect(note?.body).toBe("Gamma\n\nBeta")
    const edit = await asUser.query(api.aiEdits.get, { editId: created.editId })
    expect(edit?.status).toBe("applied")
    const versions = await asUser.query(api.noteVersions.listByNote, { noteId })
    expect(versions).toHaveLength(2)
    const post = versions.find((version) => version._id === edit?.postVersionId)
    const pre = versions.find((version) => version._id === edit?.preVersionId)
    expect(pre?.body).toBe("Alpha\n\nBeta")
    expect(pre?.title).toBe("Launch")
    expect(post?.body).toBe("Gamma\n\nBeta")
    expect(post?.source).toBe("ai-edit")
  })

  it("applyOnServer writes nothing when a quote no longer matches", async () => {
    const { t, asUser } = authed()
    const { noteId } = await seedNote(t)
    const created = await asUser.mutation(api.aiEdits.create, {
      noteId,
      origin: "chat",
      edits: [{ oldMarkdown: "Alpha", newMarkdown: "Gamma" }],
      reason: "Rename the opening",
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    await t.run(async (ctx) => {
      const note = await ctx.db.get(noteId)
      if (!note) throw new Error("missing note")
      await ctx.db.patch(noteId, { body: "Changed by hand" })
    })

    const applied = await asUser.mutation(api.aiEdits.applyOnServer, {
      editId: created.editId,
    })
    expect(applied).toEqual({ status: "failed" })

    const note = await asUser.query(api.notes.get, { noteId })
    expect(note?.body).toBe("Changed by hand")
    const edit = await asUser.query(api.aiEdits.get, { editId: created.editId })
    expect(edit?.status).toBe("failed")
    expect(edit?.error).toBe("missing")
    expect(edit?.preVersionId).toBeUndefined()
    const versions = await asUser.query(api.noteVersions.listByNote, { noteId })
    expect(versions).toHaveLength(0)
  })

  it("undo conflicts when the body changed after the edit", async () => {
    const { t, asUser } = authed()
    const { noteId } = await seedNote(t)
    const created = await asUser.mutation(api.aiEdits.create, {
      noteId,
      origin: "inline",
      edits: [{ oldMarkdown: "Beta", newMarkdown: "Gamma" }],
      reason: "Close the note",
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    await asUser.mutation(api.aiEdits.applyFromClient, {
      editId: created.editId,
      body: "Alpha\n\nGamma",
    })
    await t.run(async (ctx) => {
      await ctx.db.patch(noteId, {
        body: "Alpha\n\nTyped later",
        title: "Renamed",
      })
    })

    const undone = await asUser.mutation(api.aiEdits.undo, {
      editId: created.editId,
    })
    expect(undone).toEqual({ status: "conflict" })

    const note = await asUser.query(api.notes.get, { noteId })
    expect(note?.body).toBe("Alpha\n\nTyped later")
    expect(note?.title).toBe("Renamed")
    const edit = await asUser.query(api.aiEdits.get, { editId: created.editId })
    expect(edit?.status).toBe("applied")
  })

  it("undo restores the pre-edit body and title while the post body is intact", async () => {
    const { t, asUser } = authed()
    const { noteId } = await seedNote(t)
    const created = await asUser.mutation(api.aiEdits.create, {
      noteId,
      origin: "chat",
      edits: [{ oldMarkdown: "", newMarkdown: "Tail" }],
      reason: "Append a line",
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    await asUser.mutation(api.aiEdits.applyFromClient, {
      editId: created.editId,
      body: "Alpha\n\nBeta\n\nTail",
    })
    const appliedJob = await t.run(ctx => findEmbedding(ctx, noteId))
    expect(appliedJob?.status).toBe("pending")
    await t.run(async (ctx) => {
      await ctx.db.patch(noteId, { title: "Renamed" })
    })

    const undone = await asUser.mutation(api.aiEdits.undo, {
      editId: created.editId,
    })
    expect(undone).toEqual({ status: "undone" })
    const undoJob = await t.run(ctx => findEmbedding(ctx, noteId))
    expect(undoJob?.status).toBe("pending")
    expect(undoJob?._id).not.toBe(appliedJob?._id)
    const note = await asUser.query(api.notes.get, { noteId })
    expect(note?.body).toBe("Alpha\n\nBeta")
    expect(note?.title).toBe("Launch")
  })
})
