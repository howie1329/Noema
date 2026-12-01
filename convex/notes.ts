import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { v } from "convex/values"

import type { Doc } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { mutation, query } from "./_generated/server"
import {
  getCurrentUserIfExists,
  requireCurrentUser,
} from "./lib/auth"
import {
  buildNoteFields,
  noteStatus,
} from "./lib/note_properties"

const noteDoc = v.object({
  _id: v.id("notes"),
  _creationTime: v.number(),
  userId: v.id("users"),
  title: v.string(),
  body: v.string(),
  type: v.optional(v.string()),
  status: v.optional(noteStatus),
  tags: v.optional(v.array(v.string())),
  updatedAt: v.number(),
})

const optionalNoteTypeArg = v.optional(v.union(v.string(), v.null()))
const optionalNoteStatusArg = v.optional(v.union(noteStatus, v.null()))

function emptyNotesPage(cursor: string | null) {
  return {
    page: [] as Doc<"notes">[],
    isDone: true,
    continueCursor: cursor ?? "",
  }
}

async function requireOwnedNote(
  ctx: QueryCtx | MutationCtx,
  noteId: Doc<"notes">["_id"],
  userId: Doc<"users">["_id"],
): Promise<Doc<"notes">> {
  const note = await ctx.db.get("notes", noteId)
  if (!note || note.userId !== userId) {
    throw new Error("Note not found")
  }
  return note
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(noteDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return emptyNotesPage(args.paginationOpts.cursor)
    }
    return await ctx.db
      .query("notes")
      .withIndex("by_userId_and_updatedAt", (q) => q.eq("userId", user._id))
      .order("desc")
      .paginate(args.paginationOpts)
  },
})

export const get = query({
  args: { noteId: v.id("notes") },
  returns: v.union(noteDoc, v.null()),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return null
    }
    try {
      return await requireOwnedNote(ctx, args.noteId, user._id)
    } catch {
      return null
    }
  },
})

export const create = mutation({
  args: {
    title: v.string(),
    body: v.optional(v.string()),
    type: v.optional(v.string()),
    status: v.optional(noteStatus),
    tags: v.optional(v.array(v.string())),
  },
  returns: v.id("notes"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const now = Date.now()
    const body = args.body ?? ""
    const fields = buildNoteFields(
      {
        userId: user._id,
        title: args.title,
        body,
      },
      {
        title: args.title,
        body,
        type: args.type,
        status: args.status,
        tags: args.tags,
        updatedAt: now,
      },
    )
    return await ctx.db.insert("notes", fields)
  },
})

export const update = mutation({
  args: {
    noteId: v.id("notes"),
    title: v.optional(v.string()),
    body: v.optional(v.string()),
    type: optionalNoteTypeArg,
    status: optionalNoteStatusArg,
    tags: v.optional(v.array(v.string())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const existing = await requireOwnedNote(ctx, args.noteId, user._id)
    const now = Date.now()
    const fields = buildNoteFields(existing, {
      title: args.title,
      body: args.body,
      type: args.type,
      status: args.status,
      tags: args.tags,
      updatedAt: now,
    })
    await ctx.db.replace(args.noteId, fields)
    return null
  },
})

export const remove = mutation({
  args: { noteId: v.id("notes") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedNote(ctx, args.noteId, user._id)
    await ctx.db.delete(args.noteId)
    return null
  },
})