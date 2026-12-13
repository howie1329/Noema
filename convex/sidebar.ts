import { v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import type { MutationCtx } from "./_generated/server"
import { mutation } from "./_generated/server"
import { requireCurrentUser } from "./lib/auth"
import {
  ProjectAssignError,
  requireAssignableProject,
} from "./lib/project_assign"
import { syncChatsProjectForNote } from "./lib/sync_note_project_chats"

const siblingOrder = v.union(
  v.object({
    kind: v.literal("note"),
    noteId: v.id("notes"),
    sidebarOrder: v.number(),
  }),
  v.object({
    kind: v.literal("chat"),
    chatId: v.id("chats"),
    sidebarOrder: v.number(),
  }),
  v.object({
    kind: v.literal("project"),
    projectId: v.id("projects"),
    sidebarOrder: v.number(),
  }),
)

const moveItem = v.union(
  v.object({ kind: v.literal("note"), noteId: v.id("notes") }),
  v.object({ kind: v.literal("chat"), chatId: v.id("chats") }),
)

async function requireOwnedNote(
  ctx: MutationCtx,
  noteId: Id<"notes">,
  userId: Id<"users">,
): Promise<Doc<"notes">> {
  const note = await ctx.db.get("notes", noteId)
  if (!note || note.userId !== userId) {
    throw new Error("Note not found")
  }
  return note
}

async function requireOwnedChat(
  ctx: MutationCtx,
  chatId: Id<"chats">,
  userId: Id<"users">,
): Promise<Doc<"chats">> {
  const chat = await ctx.db.get("chats", chatId)
  if (!chat || chat.userId !== userId) {
    throw new Error("Chat not found")
  }
  return chat
}

async function destinationProjectId(
  ctx: MutationCtx,
  userId: Id<"users">,
  projectId: Id<"projects"> | null,
): Promise<Id<"projects"> | undefined> {
  if (projectId === null) return undefined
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

function replacePlacement<T extends { projectId?: Id<"projects">; sidebarOrder?: number }>(
  existing: T,
  projectId: Id<"projects"> | undefined,
  sidebarOrder: number | undefined,
  clearOrder: boolean,
): T {
  const next: T = { ...existing }
  if (projectId !== undefined) {
    next.projectId = projectId
  } else {
    delete next.projectId
  }
  if (sidebarOrder !== undefined) {
    next.sidebarOrder = sidebarOrder
  } else if (clearOrder) {
    delete next.sidebarOrder
  }
  return next
}

export const move = mutation({
  args: {
    item: moveItem,
    projectId: v.union(v.id("projects"), v.null()),
    siblingOrders: v.array(siblingOrder),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const nextProjectId = await destinationProjectId(
      ctx,
      user._id,
      args.projectId,
    )
    const clearOrder =
      args.projectId === null && args.siblingOrders.length === 0

    if (args.item.kind === "note") {
      const noteId = args.item.noteId
      const existing = await requireOwnedNote(ctx, noteId, user._id)
      const selfOrder = args.siblingOrders.find(
        (sibling) => sibling.kind === "note" && sibling.noteId === noteId,
      )
      const projectChanged =
        (existing.projectId ?? null) !== (nextProjectId ?? null)
      await ctx.db.replace(
        existing._id,
        replacePlacement(
          existing,
          nextProjectId,
          selfOrder?.kind === "note" ? selfOrder.sidebarOrder : undefined,
          clearOrder,
        ),
      )
      if (projectChanged) {
        await syncChatsProjectForNote(
          ctx,
          existing._id,
          user._id,
          nextProjectId,
        )
      }
    } else {
      const chatId = args.item.chatId
      const existing = await requireOwnedChat(ctx, chatId, user._id)
      if (existing.noteId !== undefined) {
        throw new Error("This chat stays with its note")
      }
      const selfOrder = args.siblingOrders.find(
        (sibling) => sibling.kind === "chat" && sibling.chatId === chatId,
      )
      await ctx.db.replace(
        existing._id,
        replacePlacement(
          existing,
          nextProjectId,
          selfOrder?.kind === "chat" ? selfOrder.sidebarOrder : undefined,
          clearOrder,
        ),
      )
    }

    for (const sibling of args.siblingOrders) {
      if (args.item.kind === "note" && sibling.kind === "note") {
        if (sibling.noteId === args.item.noteId) continue
      }
      if (args.item.kind === "chat" && sibling.kind === "chat") {
        if (sibling.chatId === args.item.chatId) continue
      }
      if (sibling.kind === "note") {
        const note = await ctx.db.get("notes", sibling.noteId)
        if (!note || note.userId !== user._id) continue
        await ctx.db.patch(sibling.noteId, { sidebarOrder: sibling.sidebarOrder })
        continue
      }
      if (sibling.kind === "chat") {
        const chat = await ctx.db.get("chats", sibling.chatId)
        if (!chat || chat.userId !== user._id || chat.noteId !== undefined) {
          continue
        }
        await ctx.db.patch(sibling.chatId, { sidebarOrder: sibling.sidebarOrder })
        continue
      }
      const project = await ctx.db.get("projects", sibling.projectId)
      if (!project || project.userId !== user._id) continue
      await ctx.db.patch(sibling.projectId, {
        sidebarOrder: sibling.sidebarOrder,
      })
    }

    return null
  },
})
