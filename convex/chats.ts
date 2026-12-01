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

const DEFAULT_MODEL_ID = "openai/gpt-4.1-mini"

const chatDoc = v.object({
  _id: v.id("chats"),
  _creationTime: v.number(),
  userId: v.id("users"),
  title: v.string(),
  pinned: v.boolean(),
  modelId: v.string(),
  noteId: v.optional(v.id("notes")),
  updatedAt: v.number(),
})

function emptyChatsPage(cursor: string | null) {
  return {
    page: [] as Doc<"chats">[],
    isDone: true,
    continueCursor: cursor ?? "",
  }
}

async function requireOwnedChat(
  ctx: QueryCtx | MutationCtx,
  chatId: Doc<"chats">["_id"],
  userId: Doc<"users">["_id"],
): Promise<Doc<"chats">> {
  const chat = await ctx.db.get("chats", chatId)
  if (!chat || chat.userId !== userId) {
    throw new Error("Chat not found")
  }
  return chat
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

async function deleteMessagesForChat(
  ctx: MutationCtx,
  chatId: Doc<"chats">["_id"],
) {
  for (;;) {
    const batch = await ctx.db
      .query("messages")
      .withIndex("by_chatId", (q) => q.eq("chatId", chatId))
      .take(100)
    if (batch.length === 0) {
      return
    }
    for (const message of batch) {
      await ctx.db.delete(message._id)
    }
  }
}

export const list = query({
  args: { paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(chatDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return emptyChatsPage(args.paginationOpts.cursor)
    }
    return await ctx.db
      .query("chats")
      .withIndex("by_userId_and_updatedAt", (q) => q.eq("userId", user._id))
      .order("desc")
      .paginate(args.paginationOpts)
  },
})

export const listByNote = query({
  args: {
    noteId: v.id("notes"),
    limit: v.optional(v.number()),
  },
  returns: v.array(chatDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    try {
      await requireOwnedNote(ctx, args.noteId, user._id)
    } catch {
      return []
    }
    const limit = Math.min(Math.max(args.limit ?? 50, 1), 100)
    return await ctx.db
      .query("chats")
      .withIndex("by_noteId_and_updatedAt", (q) => q.eq("noteId", args.noteId))
      .order("desc")
      .take(limit)
  },
})

export const get = query({
  args: { chatId: v.id("chats") },
  returns: v.union(chatDoc, v.null()),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return null
    }
    try {
      return await requireOwnedChat(ctx, args.chatId, user._id)
    } catch {
      return null
    }
  },
})

export const create = mutation({
  args: {
    title: v.optional(v.string()),
    modelId: v.optional(v.string()),
    noteId: v.optional(v.id("notes")),
  },
  returns: v.id("chats"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    if (args.noteId !== undefined) {
      await requireOwnedNote(ctx, args.noteId, user._id)
    }
    const now = Date.now()
    return await ctx.db.insert("chats", {
      userId: user._id,
      title: args.title ?? "New chat",
      pinned: false,
      modelId: args.modelId ?? DEFAULT_MODEL_ID,
      noteId: args.noteId,
      updatedAt: now,
    })
  },
})

export const update = mutation({
  args: {
    chatId: v.id("chats"),
    title: v.optional(v.string()),
    pinned: v.optional(v.boolean()),
    modelId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedChat(ctx, args.chatId, user._id)

    const patch: {
      title?: string
      pinned?: boolean
      modelId?: string
      updatedAt: number
    } = { updatedAt: Date.now() }
    if (args.title !== undefined) {
      patch.title = args.title
    }
    if (args.pinned !== undefined) {
      patch.pinned = args.pinned
    }
    if (args.modelId !== undefined) {
      patch.modelId = args.modelId
    }

    await ctx.db.patch(args.chatId, patch)
    return null
  },
})

export const touch = mutation({
  args: { chatId: v.id("chats") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedChat(ctx, args.chatId, user._id)
    await ctx.db.patch(args.chatId, { updatedAt: Date.now() })
    return null
  },
})

export const remove = mutation({
  args: { chatId: v.id("chats") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedChat(ctx, args.chatId, user._id)
    await deleteMessagesForChat(ctx, args.chatId)
    await ctx.db.delete(args.chatId)
    return null
  },
})
