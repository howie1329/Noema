import { v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { mutation, query } from "./_generated/server"
import {
  NOTE_EDIT_REASON_MAX,
  applyNoteSpan,
  type NoteSpanError,
} from "./lib/apply_note_span"
import { getCurrentUserIfExists, requireCurrentUser } from "./lib/auth"
import { updateNote } from "./lib/note_writes"
import { writeSnapshot } from "./lib/note_versions"

const MAX_EDITS = 5

const aiEditStatus = v.union(
  v.literal("pending"),
  v.literal("applied"),
  v.literal("failed"),
  v.literal("undone"),
)

const aiEditOrigin = v.union(v.literal("chat"), v.literal("inline"))

const editSpan = v.object({
  oldMarkdown: v.string(),
  newMarkdown: v.string(),
})

const editError = v.union(
  v.literal("stale"),
  v.literal("missing"),
  v.literal("ambiguous"),
  v.literal("empty"),
  v.literal("too_long"),
  v.literal("too_many"),
  v.literal("no_note"),
)

const aiEditDoc = v.object({
  baseBodyRevision: v.optional(v.number()),
  _id: v.id("aiEdits"),
  _creationTime: v.number(),
  noteId: v.id("notes"),
  userId: v.id("users"),
  chatId: v.optional(v.id("chats")),
  origin: aiEditOrigin,
  edits: v.array(editSpan),
  reason: v.string(),
  status: aiEditStatus,
  preVersionId: v.optional(v.id("noteVersions")),
  postVersionId: v.optional(v.id("noteVersions")),
  error: v.optional(v.string()),
  createdAt: v.number(),
  updatedAt: v.number(),
})

type EditSpan = { oldMarkdown: string; newMarkdown: string }
type EditError = NoteSpanError | "too_many" | "no_note"

async function requireOwnedNote(
  ctx: QueryCtx | MutationCtx,
  noteId: Id<"notes">,
  userId: Id<"users">,
): Promise<Doc<"notes">> {
  const note = await ctx.db.get("notes", noteId)
  if (!note || note.userId !== userId) {
    throw new Error("Note not found")
  }
  return note
}

async function requireOwnedEdit(
  ctx: QueryCtx | MutationCtx,
  editId: Id<"aiEdits">,
  userId: Id<"users">,
): Promise<Doc<"aiEdits">> {
  const edit = await ctx.db.get("aiEdits", editId)
  if (!edit || edit.userId !== userId) {
    throw new Error("Edit not found")
  }
  return edit
}

function validateEdits(
  body: string,
  edits: EditSpan[],
  reason: string,
): { ok: true } | { ok: false; error: EditError } {
  if (reason.length > NOTE_EDIT_REASON_MAX) {
    return { ok: false, error: "too_long" }
  }
  if (edits.length === 0) {
    return { ok: false, error: "empty" }
  }
  if (edits.length > MAX_EDITS) {
    return { ok: false, error: "too_many" }
  }
  let next = body
  for (const edit of edits) {
    const applied = applyNoteSpan(next, edit.oldMarkdown, edit.newMarkdown)
    if (applied.status !== "applied") {
      return { ok: false, error: applied.status }
    }
    next = applied.body
  }
  return { ok: true }
}

async function snapshotAndPatch(
  ctx: MutationCtx,
  note: Doc<"notes">,
  body: string,
): Promise<{
  preVersionId: Id<"noteVersions">
  postVersionId: Id<"noteVersions">
}> {
  const now = Date.now()
  const preVersionId = await writeSnapshot(ctx, note, "ai-edit", {
    force: true,
  })
  await updateNote(ctx, note, { body, updatedAt: now })
  const updated = await ctx.db.get("notes", note._id)
  if (!updated) {
    throw new Error("Note not found")
  }
  const postVersionId = await writeSnapshot(ctx, updated, "ai-edit", {
    force: true,
  })
  return { preVersionId, postVersionId }
}

export const create = mutation({
  args: {
    noteId: v.id("notes"),
    chatId: v.optional(v.id("chats")),
    origin: aiEditOrigin,
    expectedBodyRevision: v.number(),
    proposalId: v.optional(v.id("noteEditProposals")),
    edits: v.array(editSpan),
    reason: v.string(),
  },
  returns: v.union(
    v.object({
      ok: v.literal(true),
      editId: v.id("aiEdits"),
      edits: v.array(editSpan),
      reason: v.string(),
    }),
    v.object({
      ok: v.literal(false),
      error: editError,
    }),
  ),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const note = await requireOwnedNote(ctx, args.noteId, user._id)
    const stale = { ok: false, error: "stale" } as const
    const proposal = args.proposalId ? await ctx.db.get(args.proposalId) : null
    if (args.origin === "inline") {
      if (
        !proposal ||
        proposal.userId !== user._id ||
        proposal.noteId !== note._id ||
        proposal.origin !== "note" ||
        proposal.status !== "pending" ||
        proposal.baseBodyRevision !== args.expectedBodyRevision
      )
        return stale
      if (proposal.aiEditId) {
        const edit = await requireOwnedEdit(ctx, proposal.aiEditId, user._id)
        return {
          ok: true as const,
          editId: edit._id,
          edits: edit.edits,
          reason: edit.reason,
        }
      }
    } else if (args.proposalId) return stale
    if ((note.bodyRevision ?? 0) !== args.expectedBodyRevision) return stale
    if (args.chatId) {
      const chat = await ctx.db.get("chats", args.chatId)
      if (!chat || chat.userId !== user._id) {
        throw new Error("Chat not found")
      }
      if (chat.noteId && chat.noteId !== args.noteId) {
        return { ok: false as const, error: "no_note" as const }
      }
    }
    const valid = validateEdits(note.body, args.edits, args.reason)
    if (!valid.ok) {
      return { ok: false as const, error: valid.error }
    }
    const now = Date.now()
    const editId = await ctx.db.insert("aiEdits", {
      noteId: args.noteId,
      userId: user._id,
      chatId: args.chatId,
      origin: args.origin,
      baseBodyRevision: args.expectedBodyRevision,
      edits: args.edits,
      reason: args.reason,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    })
    if (proposal)
      await ctx.db.patch(proposal._id, { aiEditId: editId, updatedAt: now })
    return {
      ok: true as const,
      editId,
      edits: args.edits,
      reason: args.reason,
    }
  },
})

export const get = query({
  args: { editId: v.id("aiEdits") },
  returns: v.union(aiEditDoc, v.null()),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return null
    const edit = await ctx.db.get("aiEdits", args.editId)
    if (!edit || edit.userId !== user._id) return null
    return edit
  },
})

export const applyOnServer = mutation({
  args: { editId: v.id("aiEdits") },
  returns: v.object({ status: aiEditStatus }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const edit = await requireOwnedEdit(ctx, args.editId, user._id)
    if (edit.status !== "pending") {
      return { status: edit.status }
    }
    const note = await requireOwnedNote(ctx, edit.noteId, user._id)
    if (edit.baseBodyRevision !== (note.bodyRevision ?? 0)) {
      await ctx.db.patch(edit._id, {
        status: "failed",
        error: "stale",
        updatedAt: Date.now(),
      })
      return { status: "failed" as const }
    }
    let body = note.body
    for (const span of edit.edits) {
      const applied = applyNoteSpan(body, span.oldMarkdown, span.newMarkdown)
      if (applied.status !== "applied") {
        await ctx.db.patch(edit._id, {
          status: "failed",
          error: applied.status,
          updatedAt: Date.now(),
        })
        return { status: "failed" as const }
      }
      body = applied.body
    }
    const { preVersionId, postVersionId } = await snapshotAndPatch(
      ctx,
      note,
      body,
    )
    await ctx.db.patch(edit._id, {
      status: "applied",
      preVersionId,
      postVersionId,
      updatedAt: Date.now(),
    })
    return { status: "applied" as const }
  },
})

export const fail = mutation({
  args: {
    editId: v.id("aiEdits"),
    error: v.optional(v.string()),
  },
  returns: v.object({ status: aiEditStatus }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const edit = await requireOwnedEdit(ctx, args.editId, user._id)
    if (edit.status !== "pending") {
      return { status: edit.status }
    }
    await ctx.db.patch(edit._id, {
      status: "failed",
      error: args.error ?? "failed",
      updatedAt: Date.now(),
    })
    return { status: "failed" as const }
  },
})

export const undo = mutation({
  args: { editId: v.id("aiEdits") },
  returns: v.object({
    status: v.union(aiEditStatus, v.literal("conflict")),
  }),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const edit = await requireOwnedEdit(ctx, args.editId, user._id)
    if (edit.status !== "applied") {
      return { status: edit.status }
    }
    if (!edit.preVersionId || !edit.postVersionId) {
      throw new Error("Edit has no snapshots")
    }
    const pre = await ctx.db.get("noteVersions", edit.preVersionId)
    const post = await ctx.db.get("noteVersions", edit.postVersionId)
    if (!pre || !post) {
      throw new Error("Version not found")
    }
    const note = await requireOwnedNote(ctx, edit.noteId, user._id)
    if (note.body !== post.body) {
      return { status: "conflict" as const }
    }
    const now = Date.now()
    await updateNote(ctx, note, {
      body: pre.body,
      updatedAt: now,
    })
    await ctx.db.patch(edit._id, { status: "undone", updatedAt: now })
    return { status: "undone" as const }
  },
})
