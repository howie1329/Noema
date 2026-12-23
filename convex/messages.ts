import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { chatEvidence } from "./lib/learning"
import { stripMentionUrls } from "./lib/mentions"
import { refreshExchange } from "./embeddings"
import { v } from "convex/values"

import type { Doc } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { internal } from "./_generated/api"
import { internalMutation, mutation, query } from "./_generated/server"
import { getCurrentUserIfExists, requireCurrentUser } from "./lib/auth"

const messageRole = v.union(
  v.literal("system"),
  v.literal("user"),
  v.literal("assistant")
)

const messageStatus = v.union(
  v.literal("streaming"),
  v.literal("done"),
  v.literal("error")
)

const messageDoc = v.object({
  questionId: v.optional(v.id("messages")),
  _id: v.id("messages"),
  _creationTime: v.number(),
  chatId: v.id("chats"),
  userId: v.id("users"),
  uiId: v.string(),
  role: messageRole,
  parts: v.array(v.any()),
  searchText: v.optional(v.string()),
  metadata: v.optional(v.any()),
  status: messageStatus,
  modelId: v.optional(v.string()),
  errorText: v.optional(v.string()),
  updatedAt: v.number(),
})

async function requireOwnedChat(
  ctx: QueryCtx | MutationCtx,
  chatId: Doc<"chats">["_id"],
  userId: Doc<"users">["_id"]
): Promise<Doc<"chats">> {
  const chat = await ctx.db.get("chats", chatId)
  if (!chat || chat.userId !== userId) {
    throw new Error("Chat not found")
  }
  return chat
}

export const listByChat = query({
  args: {
    chatId: v.id("chats"),
    limit: v.optional(v.number()),
  },
  returns: v.array(messageDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    try {
      await requireOwnedChat(ctx, args.chatId, user._id)
    } catch {
      return []
    }
    const limit = Math.min(Math.max(args.limit ?? 200, 1), 500)
    const rows = await ctx.db
      .query("messages")
      .withIndex("by_chatId", (q) => q.eq("chatId", args.chatId))
      .order("asc")
      .take(limit)
    return rows
  },
})

export const page = query({
  args: { chatId: v.id("chats"), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(messageDoc),
  handler: async (ctx, { chatId, paginationOpts }) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user || (await ctx.db.get(chatId))?.userId !== user._id)
      return { page: [], isDone: true, continueCursor: "" }
    return ctx.db
      .query("messages")
      .withIndex("by_chatId", (q) => q.eq("chatId", chatId))
      .paginate({ ...paginationOpts, maximumBytesRead: 4000000 })
  },
})

export const upsert = mutation({
  args: {
    chatId: v.id("chats"),
    uiId: v.string(),
    questionUiId: v.optional(v.string()),
    role: messageRole,
    parts: v.array(v.any()),
    metadata: v.optional(v.any()),
    status: messageStatus,
    modelId: v.optional(v.string()),
    errorText: v.optional(v.string()),
  },
  returns: v.id("messages"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const chat = await requireOwnedChat(ctx, args.chatId, user._id)
    const now = Date.now()

    const existing = await ctx.db
      .query("messages")
      .withIndex("by_chatId_and_uiId", (q) =>
        q.eq("chatId", args.chatId).eq("uiId", args.uiId)
      )
      .unique()

    if (existing) {
      if (existing.userId !== user._id) {
        throw new Error("Message not found")
      }
      await ctx.db.patch(existing._id, {
        role: args.role,
        parts: args.parts,
        searchText: visibleText(args),
        metadata: args.metadata,
        status: args.status,
        modelId: args.modelId,
        errorText: args.errorText,
        updatedAt: now,
      })
      await ctx.db.patch(args.chatId, { updatedAt: now })
      await refreshExchange(ctx, existing._id, existing)
      if (args.role === "assistant") await chatEvidence(ctx, existing._id)
      return existing._id
    }

    const question =
      args.role === "assistant" && args.questionUiId
        ? await ctx.db
            .query("messages")
            .withIndex("by_chatId_and_uiId", (q) =>
              q.eq("chatId", args.chatId).eq("uiId", args.questionUiId!)
            )
            .unique()
        : null
    const messageId = await ctx.db.insert("messages", {
      projectId: chat.projectId,
      questionId:
        question?.role === "user" && question.userId === user._id
          ? question._id
          : undefined,
      chatId: args.chatId,
      userId: user._id,
      uiId: args.uiId,
      role: args.role,
      parts: args.parts,
      searchText: visibleText(args),
      metadata: args.metadata,
      status: args.status,
      modelId: args.modelId,
      errorText: args.errorText,
      updatedAt: now,
    })
    await ctx.db.patch(args.chatId, { updatedAt: now })
    await refreshExchange(ctx, messageId)
    await chatEvidence(ctx, messageId)
    return messageId
  },
})

export const updateByUiId = mutation({
  args: {
    chatId: v.id("chats"),
    uiId: v.string(),
    parts: v.optional(v.array(v.any())),
    metadata: v.optional(v.any()),
    status: v.optional(messageStatus),
    modelId: v.optional(v.string()),
    errorText: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedChat(ctx, args.chatId, user._id)

    const existing = await ctx.db
      .query("messages")
      .withIndex("by_chatId_and_uiId", (q) =>
        q.eq("chatId", args.chatId).eq("uiId", args.uiId)
      )
      .unique()
    if (!existing || existing.userId !== user._id) {
      throw new Error("Message not found")
    }

    const now = Date.now()
    const patch: {
      parts?: unknown[]
      metadata?: unknown
      status?: "streaming" | "done" | "error"
      modelId?: string
      errorText?: string
      updatedAt: number
    } = { updatedAt: now }
    if (args.parts !== undefined) {
      patch.parts = args.parts
    }
    if (args.metadata !== undefined) {
      patch.metadata = args.metadata
    }
    if (args.status !== undefined) {
      patch.status = args.status
    }
    if (args.modelId !== undefined) {
      patch.modelId = args.modelId
    }
    if (args.errorText !== undefined) {
      patch.errorText = args.errorText
    }

    await ctx.db.patch(existing._id, {
      ...patch,
      searchText: visibleText({ ...existing, ...patch }),
    })
    await refreshExchange(ctx, existing._id, existing)
    if (existing.role === "assistant" && args.status === "done")
      await chatEvidence(ctx, existing._id)
    await ctx.db.patch(args.chatId, { updatedAt: now })
    return null
  },
})

function visibleText(
  message: Pick<Doc<"messages">, "role" | "status" | "parts">
) {
  if (message.status !== "done" || message.role === "system") return undefined
  return (
    stripMentionUrls(
      message.parts
        .filter(
          (part) => part?.type === "text" && typeof part.text === "string"
        )
        .map((part) => part.text)
        .join("\n")
        .trim()
    ) || undefined
  )
}

export const backfillSearchText = internalMutation({
  args: { cursor: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { cursor }) => {
    const batch = await ctx.db.query("messages").paginate({
      cursor: cursor ?? null,
      numItems: 50,
      maximumBytesRead: 4_000_000,
    })
    for (const message of batch.page) {
      const searchText = visibleText(message)
      if (searchText !== message.searchText) {
        await ctx.db.patch("messages", message._id, { searchText })
      }
    }
    if (!batch.isDone) {
      await ctx.scheduler.runAfter(0, internal.messages.backfillSearchText, {
        cursor: batch.continueCursor,
      })
    }
    return null
  },
})
