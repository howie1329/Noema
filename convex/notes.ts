import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { v } from "convex/values"

import type { Doc, Id } from "./_generated/dataModel"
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
import {
  ProjectAssignError,
  requireAssignableProject,
} from "./lib/project_assign"
import { sortSidebarNotes } from "./lib/sidebar_order"
import { syncChatsProjectForNote } from "./lib/sync_note_project_chats"

const noteDoc = v.object({
  _id: v.id("notes"),
  _creationTime: v.number(),
  userId: v.id("users"),
  title: v.string(),
  body: v.string(),
  type: v.optional(v.string()),
  status: v.optional(noteStatus),
  tags: v.optional(v.array(v.string())),
  projectId: v.optional(v.id("projects")),
  sidebarOrder: v.optional(v.number()),
  updatedAt: v.number(),
})

const optionalNoteTypeArg = v.optional(v.union(v.string(), v.null()))
const optionalNoteStatusArg = v.optional(v.union(noteStatus, v.null()))
const optionalProjectIdArg = v.optional(v.union(v.id("projects"), v.null()))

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

async function resolveProjectIdForWrite(
  ctx: MutationCtx,
  userId: Id<"users">,
  projectId: Id<"projects"> | null | undefined,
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

export const listLoose = query({
  args: {
    limit: v.optional(v.number()),
  },
  returns: v.array(noteDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    const limit = Math.min(Math.max(args.limit ?? 50, 1), 100)
    const notes = await ctx.db
      .query("notes")
      .withIndex("by_userId_and_updatedAt", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(limit * 3)
    const loose = notes.filter((n) => n.projectId === undefined)
    return loose.slice(0, limit)
  },
})

export const listByProject = query({
  args: {
    projectId: v.id("projects"),
    limit: v.optional(v.number()),
  },
  returns: v.array(noteDoc),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    const limit = Math.min(Math.max(args.limit ?? 8, 1), 100)
    const fetched = await ctx.db
      .query("notes")
      .withIndex("by_projectId_and_updatedAt", (q) =>
        q.eq("projectId", args.projectId),
      )
      .order("desc")
      .filter((q) => q.eq(q.field("userId"), user._id))
      .take(Math.min(limit * 4, 100))
    return sortSidebarNotes(fetched).slice(0, limit)
  },
})

export const countsByProject = query({
  args: {},
  returns: v.array(
    v.object({
      projectId: v.id("projects"),
      count: v.number(),
    }),
  ),
  handler: async (ctx) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    const notes = await ctx.db
      .query("notes")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .collect()
    const counts = new Map<Id<"projects">, number>()
    for (const note of notes) {
      if (note.projectId === undefined) continue
      counts.set(note.projectId, (counts.get(note.projectId) ?? 0) + 1)
    }
    return [...counts.entries()].map(([projectId, count]) => ({
      projectId,
      count,
    }))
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
    projectId: v.optional(v.id("projects")),
  },
  returns: v.id("notes"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const now = Date.now()
    const body = args.body ?? ""
    const patch: Parameters<typeof buildNoteFields>[1] = {
      title: args.title,
      body,
      type: args.type,
      status: args.status,
      tags: args.tags,
      updatedAt: now,
    }
    if (args.projectId !== undefined) {
      const resolved = await resolveProjectIdForWrite(
        ctx,
        user._id,
        args.projectId,
      )
      patch.projectId = resolved ?? null
    }
    const fields = buildNoteFields(
      {
        userId: user._id,
        title: args.title,
        body,
      },
      patch,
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
    projectId: optionalProjectIdArg,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const existing = await requireOwnedNote(ctx, args.noteId, user._id)
    const now = Date.now()

    let projectPatch: Id<"projects"> | null | undefined = args.projectId
    if (args.projectId !== undefined && args.projectId !== null) {
      await resolveProjectIdForWrite(ctx, user._id, args.projectId)
    }

    const fields = buildNoteFields(existing, {
      title: args.title,
      body: args.body,
      type: args.type,
      status: args.status,
      tags: args.tags,
      projectId: projectPatch,
      updatedAt: now,
    })
    await ctx.db.replace(args.noteId, fields)

    if (args.projectId !== undefined) {
      await syncChatsProjectForNote(
        ctx,
        args.noteId,
        user._id,
        fields.projectId,
      )
    }
    return null
  },
})

export const moveInSidebar = mutation({
  args: {
    noteId: v.id("notes"),
    projectId: v.union(v.id("projects"), v.null()),
    siblingOrders: v.optional(
      v.array(
        v.object({
          noteId: v.id("notes"),
          sidebarOrder: v.number(),
        }),
      ),
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const existing = await requireOwnedNote(ctx, args.noteId, user._id)

    let nextProjectId: Id<"projects"> | undefined
    if (args.projectId === null) {
      nextProjectId = undefined
    } else {
      await resolveProjectIdForWrite(ctx, user._id, args.projectId)
      nextProjectId = args.projectId
    }

    const projectChanged =
      (existing.projectId ?? null) !== (nextProjectId ?? null)

    const next: Doc<"notes"> = { ...existing }
    if (nextProjectId !== undefined) {
      next.projectId = nextProjectId
    } else {
      delete next.projectId
    }

    const selfOrder = args.siblingOrders?.find(
      (sibling) => sibling.noteId === args.noteId,
    )
    if (selfOrder) {
      next.sidebarOrder = selfOrder.sidebarOrder
    } else if (args.projectId === null) {
      delete next.sidebarOrder
    }

    await ctx.db.replace(args.noteId, next)

    if (args.siblingOrders) {
      for (const sibling of args.siblingOrders) {
        if (sibling.noteId === args.noteId) continue
        const doc = await ctx.db.get("notes", sibling.noteId)
        if (!doc || doc.userId !== user._id) continue
        await ctx.db.patch(sibling.noteId, {
          sidebarOrder: sibling.sidebarOrder,
        })
      }
    }

    if (projectChanged) {
      await syncChatsProjectForNote(ctx, args.noteId, user._id, nextProjectId)
    }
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