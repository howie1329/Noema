import { v } from "convex/values"
import { mutation, query, internalMutation } from "./_generated/server"
import { internal } from "./_generated/api"
import { getCurrentUserIfExists, requireCurrentUser } from "./lib/auth"
import { membership, ownedSpace, preferences } from "./lib/workspace"

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return null
    return ctx.db
      .query("workspaces")
      .withIndex("by_owner", (q) => q.eq("userId", user._id))
      .collect()
  },
})

// Advance a single bounded batch. The durable cursor lets another tab resume safely.
export const ensureDefault = mutation({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx)
    let space = await ctx.db
      .query("workspaces")
      .withIndex("by_owner", (q) => q.eq("userId", user._id))
      .first()
    if (!space) {
      const first = user.name?.trim().split(/\s+/)[0]
      const id = await ctx.db.insert("workspaces", {
        userId: user._id,
        name: first ? first.slice(0, 68) + "'s workspace" : "Personal",
        order: 0,
        isDefault: true,
        backfill: { table: "projects", cursor: null },
      })
      space = await ctx.db.get(id)
    }
    if (!space?.backfill) return true
    const { table, cursor } = space.backfill
    const batch = await ctx.db
      .query(table)
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .paginate({ cursor, numItems: 50, maximumBytesRead: 2000000 })
    for (const item of batch.page) {
      if ("projectId" in item && item.projectId) continue
      if (await membership(ctx, space._id, item._id)) continue
      const order =
        item.sidebarOrder !== undefined
          ? item.sidebarOrder * 1024
          : ("name" in item ? 4e12 : 8e12) - item.updatedAt
      await ctx.db.insert("workspaceItems", {
        workspaceId: space._id,
        itemId: item._id,
        order,
        excluded: false,
      })
    }
    const next =
      table === "projects" ? "notes" : table === "notes" ? "chats" : null
    const backfill = batch.isDone
      ? next
        ? ({ table: next, cursor: null } as const)
        : undefined
      : { table, cursor: batch.continueCursor }
    await ctx.db.patch(space._id, { backfill })
    return !backfill
  },
})

export const create = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireCurrentUser(ctx)
    const last = await ctx.db
      .query("workspaces")
      .withIndex("by_owner", (q) => q.eq("userId", user._id))
      .order("desc")
      .first()
    if (!last) throw new Error("Set up your default workspace first")
    return ctx.db.insert("workspaces", {
      userId: user._id,
      name: "Untitled workspace",
      order: last.order + 1,
      isDefault: false,
    })
  },
})
const workspaceId = v.id("workspaces")
export const rename = mutation({
  args: { workspaceId, name: v.string() },
  handler: async (ctx, args) => {
    await ownedSpace(ctx, (await requireCurrentUser(ctx))._id, args.workspaceId)
    const name = args.name.trim()
    if (!name || name.length > 80)
      throw new Error("Enter a name up to 80 characters")
    await ctx.db.patch(args.workspaceId, { name })
  },
})
export const cleanup = internalMutation({
  args: { workspaceId },
  returns: v.null(),
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("workspaceItems")
      .withIndex("by_order", (q) => q.eq("workspaceId", args.workspaceId))
      .take(250)
    for (const row of rows) await ctx.db.delete(row._id)
    if (rows.length === 250)
      await ctx.scheduler.runAfter(0, internal.workspaces.cleanup, args)
    return null
  },
})
export const remove = mutation({
  args: { workspaceId },
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    const space = await ownedSpace(ctx, user._id, args.workspaceId)
    if (space.isDefault)
      throw new Error("The default workspace cannot be deleted")
    const prefs = await preferences(ctx, user._id, space._id)
    if (prefs) await ctx.db.delete(prefs._id)
    await ctx.db.delete(space._id)
    await ctx.scheduler.runAfter(0, internal.workspaces.cleanup, args)
  },
})
