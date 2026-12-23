import { internal } from "./_generated/api"
import { join, preferences, ownedSpace } from "./lib/workspace"
import { invalidateSearch } from "./lib/search_revision"
import { v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { mutation, query } from "./_generated/server"
import { getCurrentUserIfExists, requireCurrentUser } from "./lib/auth"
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
  })
)

const moveItem = v.union(
  v.object({ kind: v.literal("note"), noteId: v.id("notes") }),
  v.object({ kind: v.literal("chat"), chatId: v.id("chats") })
)

async function requireOwnedNote(
  ctx: MutationCtx,
  noteId: Id<"notes">,
  userId: Id<"users">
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
  userId: Id<"users">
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
  projectId: Id<"projects"> | null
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

function replacePlacement<
  T extends { projectId?: Id<"projects">; sidebarOrder?: number },
>(
  existing: T,
  projectId: Id<"projects"> | undefined,
  sidebarOrder: number | undefined,
  clearOrder: boolean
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
    workspaceId: v.optional(v.id("workspaces")),
    item: moveItem,
    projectId: v.union(v.id("projects"), v.null()),
    siblingOrders: v.array(siblingOrder),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    if (args.workspaceId)
      await join(
        ctx,
        user._id,
        args.workspaceId,
        args.item.kind === "note" ? args.item.noteId : args.item.chatId
      )
    const nextProjectId = await destinationProjectId(
      ctx,
      user._id,
      args.projectId
    )
    const clearOrder =
      args.projectId === null && args.siblingOrders.length === 0

    if (args.item.kind === "note") {
      const noteId = args.item.noteId
      const existing = await requireOwnedNote(ctx, noteId, user._id)
      const selfOrder = args.siblingOrders.find(
        (sibling) => sibling.kind === "note" && sibling.noteId === noteId
      )
      const projectChanged =
        (existing.projectId ?? null) !== (nextProjectId ?? null)
      await ctx.db.replace(
        existing._id,
        replacePlacement(
          existing,
          nextProjectId,
          selfOrder?.kind === "note" ? selfOrder.sidebarOrder : undefined,
          clearOrder
        )
      )
      if (projectChanged) {
        await invalidateSearch(ctx, user._id)
        await syncChatsProjectForNote(
          ctx,
          existing._id,
          user._id,
          nextProjectId
        )
      }
    } else {
      const chatId = args.item.chatId
      const existing = await requireOwnedChat(ctx, chatId, user._id)
      if (existing.noteId !== undefined) {
        throw new Error("This chat stays with its note")
      }
      if (existing.projectId !== nextProjectId)
        await ctx.scheduler.runAfter(0, internal.embeddings.syncScope, {
          chatId,
        })
      const selfOrder = args.siblingOrders.find(
        (sibling) => sibling.kind === "chat" && sibling.chatId === chatId
      )
      await ctx.db.replace(
        existing._id,
        replacePlacement(
          existing,
          nextProjectId,
          selfOrder?.kind === "chat" ? selfOrder.sidebarOrder : undefined,
          clearOrder
        )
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
        await ctx.db.patch(sibling.noteId, {
          sidebarOrder: sibling.sidebarOrder,
        })
        continue
      }
      if (sibling.kind === "chat") {
        const chat = await ctx.db.get("chats", sibling.chatId)
        if (!chat || chat.userId !== user._id || chat.noteId !== undefined) {
          continue
        }
        await ctx.db.patch(sibling.chatId, {
          sidebarOrder: sibling.sidebarOrder,
        })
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

const contentId = v.union(v.id("notes"), v.id("chats"))
const shortcutId = v.union(contentId, v.id("projects"))
const shortcut = v.object({
  id: shortcutId,
  kind: v.union(v.literal("note"), v.literal("chat"), v.literal("folder")),
  title: v.string(),
  folder: v.optional(v.string()),
})

async function resolveShortcut(
  ctx: QueryCtx,
  userId: Id<"users">,
  id: Id<"notes" | "chats" | "projects">
) {
  const item = await ctx.db.get(id)
  if (!item || item.userId !== userId) return null
  if ("name" in item) {
    return item.archived
      ? null
      : {
          id,
          kind: "folder" as const,
          title: item.name.trim() || "Untitled folder",
        }
  }
  const folder = item.projectId ? await ctx.db.get(item.projectId) : null
  if (
    item.projectId &&
    (!folder || folder.archived || folder.userId !== userId)
  )
    return null
  const kind = "body" in item ? ("note" as const) : ("chat" as const)
  return {
    id,
    kind,
    title:
      item.title.trim() || (kind === "note" ? "Untitled" : "Untitled chat"),
    folder: folder?.name,
  }
}

export const getShortcuts = query({
  args: {
    workspaceId: v.optional(v.id("workspaces")),
    allRecent: v.optional(v.boolean()),
  },
  returns: v.object({ pins: v.array(shortcut), recent: v.array(shortcut) }),
  handler: async (ctx, { allRecent, workspaceId }) => {
    const user = await getCurrentUserIfExists(ctx)
    const prefs = user && (await preferences(ctx, user._id, workspaceId))
    if (!user || !prefs) return { pins: [], recent: [] }
    const pinned = new Set(prefs.pins)
    const pins = await Promise.all(
      prefs.pins.map((id) => resolveShortcut(ctx, user._id, id))
    )
    const recent = []
    for (const id of prefs.recent) {
      if (pinned.has(id)) continue
      const row = await resolveShortcut(ctx, user._id, id)
      if (row) recent.push(row)
      if (recent.length === (allRecent ? 25 : 5)) break
    }
    return { pins: pins.filter((row) => row !== null), recent }
  },
})

export const setPinned = mutation({
  args: {
    workspaceId: v.optional(v.id("workspaces")),
    id: shortcutId,
    pinned: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, { workspaceId, id, pinned }) => {
    const { _id: userId } = await requireCurrentUser(ctx)
    if (!(await resolveShortcut(ctx, userId, id)))
      throw new Error("Item unavailable")
    const key =
      workspaceId && !(await ownedSpace(ctx, userId, workspaceId)).isDefault
        ? workspaceId
        : undefined
    const prefs = await preferences(ctx, userId, workspaceId)
    if (workspaceId && pinned) await join(ctx, userId, workspaceId, id)
    const current = prefs?.pins ?? []
    if (current.includes(id) === pinned) return null
    const pins = pinned ? [...current, id] : current.filter((key) => key !== id)
    if (prefs) await ctx.db.patch(prefs._id, { pins })
    else
      await ctx.db.insert("sidebarPreferences", {
        userId,
        workspaceId: key,
        pins,
        recent: [],
      })
    return null
  },
})

export const recordOpen = mutation({
  args: { workspaceId: v.optional(v.id("workspaces")), id: contentId },
  returns: v.null(),
  handler: async (ctx, { workspaceId, id }) => {
    const { _id: userId } = await requireCurrentUser(ctx)
    if (!(await resolveShortcut(ctx, userId, id))) return null
    const key =
      workspaceId && !(await ownedSpace(ctx, userId, workspaceId)).isDefault
        ? workspaceId
        : undefined
    const prefs = await preferences(ctx, userId, workspaceId)
    if (workspaceId) await join(ctx, userId, workspaceId, id)
    if (prefs?.recent[0] === id) return null
    const recent = [
      id,
      ...(prefs?.recent ?? []).filter((key) => key !== id),
    ].slice(0, 25)
    if (prefs) await ctx.db.patch(prefs._id, { recent })
    else
      await ctx.db.insert("sidebarPreferences", {
        userId,
        workspaceId: key,
        pins: [],
        recent,
      })
    return null
  },
})
