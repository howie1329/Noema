import { join } from "./lib/workspace"
import { invalidateSearch } from "./lib/search_revision"
import {
  paginationOptsValidator,
  paginationResultValidator,
} from "convex/server"
import { v } from "convex/values"

import type { Doc } from "./_generated/dataModel"
import type { MutationCtx, QueryCtx } from "./_generated/server"
import { mutation, query } from "./_generated/server"
import { getCurrentUserIfExists, requireCurrentUser } from "./lib/auth"
import {
  normalizeProjectName,
  ProjectAssignError,
  requireOwnedProject,
} from "./lib/project_assign"

const projectDoc = v.object({
  _id: v.id("projects"),
  _creationTime: v.number(),
  userId: v.id("users"),
  name: v.string(),
  instructions: v.optional(v.string()),
  archived: v.boolean(),
  sidebarOrder: v.optional(v.number()),
  updatedAt: v.number(),
})

async function requireOwnedProjectDoc(
  ctx: QueryCtx | MutationCtx,
  projectId: Doc<"projects">["_id"],
  userId: Doc<"users">["_id"]
): Promise<Doc<"projects">> {
  try {
    return await requireOwnedProject(ctx, projectId, userId)
  } catch {
    throw new Error("Project not found")
  }
}

export const items = query({
  args: {
    projectId: v.id("projects"),
    table: v.union(v.literal("notes"), v.literal("chats")),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(
    v.object({
      id: v.union(v.id("notes"), v.id("chats")),
      kind: v.union(v.literal("note"), v.literal("chat")),
      title: v.string(),
      updatedAt: v.number(),
    })
  ),
  handler: async (ctx, { projectId, table, paginationOpts }) => {
    const user = await getCurrentUserIfExists(ctx)
    const project = user && (await ctx.db.get("projects", projectId))
    if (!user || project?.userId !== user._id) {
      return { page: [], isDone: true, continueCursor: "" }
    }
    const result = await ctx.db
      .query(table)
      .withIndex("by_projectId_and_updatedAt", (q) =>
        q.eq("projectId", projectId)
      )
      .order("desc")
      .paginate(paginationOpts)
    const kind: "note" | "chat" = table === "notes" ? "note" : "chat"
    return {
      ...result,
      page: result.page
        .filter((item) => item.userId === user._id)
        .map((item) => ({
          id: item._id,
          kind,
          title:
            item.title.trim() ||
            (kind === "note" ? "Untitled" : "Untitled chat"),
          updatedAt: item.updatedAt,
        })),
    }
  },
})

export const list = query({
  args: {},
  returns: v.array(projectDoc),
  handler: async (ctx) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    return await ctx.db
      .query("projects")
      .withIndex("by_userId_and_archived_and_updatedAt", (q) =>
        q.eq("userId", user._id).eq("archived", false)
      )
      .order("desc")
      .collect()
  },
})

export const listArchived = query({
  args: {},
  returns: v.array(projectDoc),
  handler: async (ctx) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return []
    }
    return await ctx.db
      .query("projects")
      .withIndex("by_userId_and_archived_and_updatedAt", (q) =>
        q.eq("userId", user._id).eq("archived", true)
      )
      .order("desc")
      .collect()
  },
})

export const get = query({
  args: { projectId: v.id("projects") },
  returns: v.union(projectDoc, v.null()),
  handler: async (ctx, args) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) {
      return null
    }
    try {
      return await requireOwnedProjectDoc(ctx, args.projectId, user._id)
    } catch {
      return null
    }
  },
})

export const create = mutation({
  args: { workspaceId: v.optional(v.id("workspaces")), name: v.string() },
  returns: v.id("projects"),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    let name: string
    try {
      name = normalizeProjectName(args.name)
    } catch (error) {
      if (error instanceof ProjectAssignError) {
        throw new Error(error.message)
      }
      throw error
    }
    const now = Date.now()
    const id = await ctx.db.insert("projects", {
      userId: user._id,
      name,
      archived: false,
      updatedAt: now,
    })
    if (args.workspaceId) await join(ctx, user._id, args.workspaceId, id)
    return id
  },
})

export const update = mutation({
  args: {
    projectId: v.id("projects"),
    name: v.optional(v.string()),
    instructions: v.optional(v.union(v.string(), v.null())),
    archived: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const existing = await requireOwnedProjectDoc(ctx, args.projectId, user._id)
    const now = Date.now()
    const next: Doc<"projects"> = {
      ...existing,
      updatedAt: now,
    }
    if (args.name !== undefined) {
      try {
        next.name = normalizeProjectName(args.name)
      } catch (error) {
        if (error instanceof ProjectAssignError) {
          throw new Error(error.message)
        }
        throw error
      }
    }
    if (args.instructions !== undefined) {
      if (args.instructions === null || args.instructions.trim() === "") {
        delete next.instructions
      } else {
        next.instructions = args.instructions.trim()
      }
    }
    if (args.archived !== undefined) {
      next.archived = args.archived
    }
    if (next.name !== existing.name) await invalidateSearch(ctx, user._id)
    await ctx.db.replace(args.projectId, next)
    return null
  },
})
