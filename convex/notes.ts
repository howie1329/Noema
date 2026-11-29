import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { v } from "convex/values"

import type { Doc } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { mutation, query } from "./_generated/server"

const noteDoc = v.object({
  _id: v.id("notes"),
  _creationTime: v.number(),
  userId: v.id("users"),
  title: v.string(),
  body: v.string(),
  updatedAt: v.number(),
})

async function getCurrentUserIfExists(
  ctx: QueryCtx,
): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    return null
  }
  return await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique()
}

async function requireCurrentUser(
  ctx: QueryCtx | MutationCtx,
): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) {
    throw new Error("Not authenticated")
  }
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier),
    )
    .unique()
  if (!user) {
    throw new Error("User not found")
  }
  return user
}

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
  },
  returns: v.id("notes"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const now = Date.now()
    return await ctx.db.insert("notes", {
      userId: user._id,
      title: args.title,
      body: args.body ?? "",
      updatedAt: now,
    })
  },
})

export const update = mutation({
  args: {
    noteId: v.id("notes"),
    title: v.optional(v.string()),
    body: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedNote(ctx, args.noteId, user._id)

    const patch: {
      title?: string
      body?: string
      updatedAt: number
    } = { updatedAt: Date.now() }
    if (args.title !== undefined) {
      patch.title = args.title
    }
    if (args.body !== undefined) {
      patch.body = args.body
    }

    await ctx.db.patch(args.noteId, patch)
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