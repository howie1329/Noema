import { internal } from "./_generated/api"
import { unlink } from "./learning"
import { cancel } from "./lib/learning"
import { invalidateSearch } from "./lib/search_revision"
import { join, clearMemberships } from "./lib/workspace"
import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { mutation, query } from "./_generated/server"
import { getCurrentUserIfExists, requireCurrentUser } from "./lib/auth"
import {
  ProjectAssignError,
  requireAssignableProject,
} from "./lib/project_assign"
import { sortSidebarNotes } from "./lib/sidebar_order"

const DEFAULT_MODEL_ID = "openai/gpt-4.1-mini"

const chatDoc = v.object({
  _id: v.id("chats"),
  _creationTime: v.number(),
  userId: v.id("users"),
  title: v.string(),
  pinned: v.boolean(),
  modelId: v.string(),
  noteId: v.optional(v.id("notes")),
  projectId: v.optional(v.id("projects")),
  sidebarOrder: v.optional(v.number()),
  updatedAt: v.number(),
})

const optionalProjectIdArg = v.optional(v.union(v.id("projects"), v.null()))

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
  userId: Doc<"users">["_id"]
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
  userId: Doc<"users">["_id"]
): Promise<Doc<"notes">> {
  const note = await ctx.db.get("notes", noteId)
  if (!note || note.userId !== userId) {
    throw new Error("Note not found")
  }
  return note
}

async function resolveProjectIdForWrite(
  ctx: MutationCtx,
  userId: Id<"users">,
  projectId: Id<"projects"> | null | undefined
): Promise<Id<"projects"> | undefined> {
  if (projectId === undefined || projectId === null) {
    return undefined
  }
  try {
    await requireAssignableProject(ctx, projectId, userId)
    return projectId
  } catch (error) {
    if (error instanceof ProjectAssignError) {
      throw new Error(error.message)
    }
    throw error
  }
}

async function deleteMessagesForChat(
  ctx: MutationCtx,
  chatId: Doc<"chats">["_id"]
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
      if (message.questionId) {
        const row = await ctx.db
          .query("chatEmbeddings")
          .withIndex("by_answer", (q) => q.eq("answerId", message._id))
          .unique()
        if (row) await ctx.db.delete(row._id)
      }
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

export const listByProject = query({
  args: {
    projectId: v.id("projects"),
    limit: v.optional(v.number()),
  },
  returns: v.array(chatDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    const limit = Math.min(Math.max(args.limit ?? 8, 1), 100)
    const fetched = await ctx.db
      .query("chats")
      .withIndex("by_projectId_and_updatedAt", (q) =>
        q.eq("projectId", args.projectId)
      )
      .order("desc")
      .filter((q) => q.eq(q.field("userId"), user._id))
      .take(Math.min(limit * 4, 100))
    return sortSidebarNotes(fetched).slice(0, limit)
  },
})

export const listLoose = query({
  args: {
    limit: v.optional(v.number()),
  },
  returns: v.array(chatDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    const limit = Math.min(Math.max(args.limit ?? 50, 1), 100)
    const chats = await ctx.db
      .query("chats")
      .withIndex("by_loose", (q) =>
        q.eq("userId", user._id).eq("projectId", undefined)
      )
      .order("desc")
      .take(limit)
    return chats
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
    workspaceId: v.optional(v.id("workspaces")),
    title: v.optional(v.string()),
    modelId: v.optional(v.string()),
    noteId: v.optional(v.id("notes")),
    projectId: v.optional(v.id("projects")),
  },
  returns: v.id("chats"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    let note: Doc<"notes"> | undefined
    if (args.noteId !== undefined) {
      note = await requireOwnedNote(ctx, args.noteId, user._id)
    }

    let projectId: Id<"projects"> | undefined
    if (args.projectId !== undefined) {
      projectId = await resolveProjectIdForWrite(ctx, user._id, args.projectId)
    } else if (note?.projectId !== undefined) {
      projectId = note.projectId
    }

    const now = Date.now()
    const doc: Omit<Doc<"chats">, "_id" | "_creationTime"> = {
      userId: user._id,
      title: args.title ?? "New chat",
      pinned: false,
      modelId: args.modelId ?? DEFAULT_MODEL_ID,
      noteId: args.noteId,
      updatedAt: now,
    }
    if (projectId !== undefined) {
      doc.projectId = projectId
    }
    const id = await ctx.db.insert("chats", doc)
    if (args.workspaceId) await join(ctx, user._id, args.workspaceId, id)
    return id
  },
})

export const update = mutation({
  args: {
    chatId: v.id("chats"),
    title: v.optional(v.string()),
    pinned: v.optional(v.boolean()),
    modelId: v.optional(v.string()),
    projectId: optionalProjectIdArg,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const existing = await requireOwnedChat(ctx, args.chatId, user._id)
    const now = Date.now()

    if (
      args.projectId !== undefined &&
      (args.projectId ?? undefined) !== existing.projectId
    ) {
      await cancel(ctx, existing._id)
      await ctx.scheduler.runAfter(0, internal.embeddings.syncScope, {
        chatId: existing._id,
      })
    }
    if (args.projectId !== undefined && existing.noteId !== undefined) {
      throw new Error("This chat stays with its note")
    }

    if (args.projectId !== undefined && args.projectId !== null) {
      await resolveProjectIdForWrite(ctx, user._id, args.projectId)
      await ctx.db.patch(args.chatId, {
        projectId: args.projectId,
        updatedAt: now,
      })
    } else if (args.projectId === null) {
      const next: Doc<"chats"> = { ...existing, updatedAt: now }
      delete (next as { projectId?: Id<"projects"> }).projectId
      await ctx.db.replace(args.chatId, next)
    }

    const patch: {
      title?: string
      pinned?: boolean
      modelId?: string
      updatedAt?: number
    } = {}
    if (args.title !== undefined) {
      patch.title = args.title
    }
    if (args.pinned !== undefined) {
      patch.pinned = args.pinned
    }
    if (args.modelId !== undefined) {
      patch.modelId = args.modelId
    }
    if (
      args.title !== undefined ||
      args.pinned !== undefined ||
      args.modelId !== undefined
    ) {
      patch.updatedAt = now
      await ctx.db.patch(args.chatId, patch)
    }
    if (args.title !== undefined || args.projectId !== undefined)
      await invalidateSearch(ctx, user._id)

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
  args: { memoryToken: v.optional(v.string()), chatId: v.id("chats") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    await requireOwnedChat(ctx, args.chatId, user._id)
    await unlink(ctx, user._id, args.chatId, args.memoryToken)
    await deleteMessagesForChat(ctx, args.chatId)
    await clearMemberships(ctx, args.chatId)
    await ctx.db.delete(args.chatId)
    await invalidateSearch(ctx, user._id)
    return null
  },
})
