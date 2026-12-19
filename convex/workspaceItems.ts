import { paginationOptsValidator } from "convex/server"
import { v } from "convex/values"
import { mutation, query, type QueryCtx } from "./_generated/server"
import type { Doc } from "./_generated/dataModel"
import { requireCurrentUser } from "./lib/auth"
import {
  itemId,
  join,
  membership,
  ownedSpace,
  preferences,
} from "./lib/workspace"

const workspaceId = v.id("workspaces")
const args = { workspaceId, id: itemId }
export const add = mutation({
  args,
  handler: async (ctx, { workspaceId, id }) => {
    await join(ctx, (await requireCurrentUser(ctx))._id, workspaceId, id)
  },
})
export const remove = mutation({
  args,
  handler: async (ctx, { workspaceId, id }) => {
    const user = await requireCurrentUser(ctx)
    const prefs = await preferences(ctx, user._id, workspaceId)
    const item = await ctx.db.get(id)
    if (!item || item.userId !== user._id) throw new Error("Item unavailable")
    const row = await membership(ctx, workspaceId, id)
    const parent =
      "projectId" in item && item.projectId
        ? await membership(ctx, workspaceId, item.projectId)
        : null
    if (parent && !parent.excluded) {
      if (row) await ctx.db.patch(row._id, { excluded: true })
      else
        await ctx.db.insert("workspaceItems", {
          workspaceId,
          itemId: id,
          order: 0,
          excluded: true,
        })
    } else if (row) await ctx.db.delete(row._id)
    if (prefs)
      await ctx.db.patch(prefs._id, {
        pins: prefs.pins.filter((key) => key !== id),
        recent: prefs.recent.filter((key) => key !== id),
      })
  },
})

export const reorder = mutation({
  args: { ...args, after: v.union(itemId, v.null()) },
  handler: async (ctx, { workspaceId, id, after }) => {
    const user = await requireCurrentUser(ctx)
    const row = await join(ctx, user._id, workspaceId, id)
    const prev = after ? await membership(ctx, workspaceId, after) : null
    if (after && (!prev || prev.excluded || after === id))
      throw new Error("Invalid position")
    const next = await ctx.db
      .query("workspaceItems")
      .withIndex("by_order", (q) => {
        const base = q.eq("workspaceId", workspaceId).eq("excluded", false)
        return prev ? base.gt("order", prev.order) : base
      })
      .filter((q) => q.neq(q.field("_id"), row._id))
      .first()
    const low = prev?.order ?? (next?.order ?? 0) - 2048
    const high = next?.order ?? low + 2048
    const order = (low + high) / 2
    if (order === low || order === high)
      throw new Error("Cannot place item here")
    await ctx.db.patch(row._id, { order })
  },
})

type Content = Doc<"notes" | "chats" | "projects">
async function describe(
  ctx: QueryCtx,
  space: Doc<"workspaces">,
  item: Content,
  root = false
) {
  if (item.userId !== space.userId) return null
  const folder =
    "projectId" in item && item.projectId
      ? await ctx.db.get(item.projectId)
      : null
  if (folder && (folder.archived || folder.userId !== space.userId)) return null
  const parent = folder ? await membership(ctx, space._id, folder._id) : null
  if (root && parent && !parent.excluded) return null
  const direct = root ? null : await membership(ctx, space._id, item._id)
  const member =
    root || (direct ? !direct.excluded : !!parent && !parent.excluded)
  const common = {
    updatedAt: item.updatedAt,
    created: item._creationTime,
    folder: folder?.name,
    member,
  }
  if ("name" in item)
    return item.archived
      ? null
      : { ...common, kind: "folder" as const, _id: item._id, title: item.name }
  if ("body" in item)
    return {
      ...common,
      kind: "note" as const,
      _id: item._id,
      title: item.title,
    }
  return {
    ...common,
    kind: "chat" as const,
    _id: item._id,
    title: item.title,
    noteId: item.noteId,
  }
}

export const list = query({
  args: { workspaceId, paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    const space = await ownedSpace(
      ctx,
      (await requireCurrentUser(ctx))._id,
      args.workspaceId
    )
    const result = await ctx.db
      .query("workspaceItems")
      .withIndex("by_order", (q) =>
        q.eq("workspaceId", space._id).eq("excluded", false)
      )
      .paginate(args.paginationOpts)
    const rows = await Promise.all(
      result.page.map(async (row) => {
        const item = await ctx.db.get(row.itemId)
        const info = item && (await describe(ctx, space, item, true))
        return info ? { ...info, sidebarOrder: row.order } : null
      })
    )
    return { ...result, page: rows.filter((row) => row !== null) }
  },
})

export const exclusions = query({
  args: { workspaceId },
  handler: async (ctx, args) => {
    const space = await ownedSpace(
      ctx,
      (await requireCurrentUser(ctx))._id,
      args.workspaceId
    )
    const rows = await ctx.db
      .query("workspaceItems")
      .withIndex("by_order", (q) =>
        q.eq("workspaceId", space._id).eq("excluded", true)
      )
      .collect()
    return rows.map((row) => row.itemId)
  },
})

export const browse = query({
  args: {
    workspaceId,
    search: v.optional(v.string()),
    membersOnly: v.optional(v.boolean()),
    unfiled: v.optional(v.boolean()),
    table: v.union(
      v.literal("projects"),
      v.literal("notes"),
      v.literal("chats")
    ),
    sort: v.union(
      v.literal("modified"),
      v.literal("created"),
      v.literal("name")
    ),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, args) => {
    const space = await ownedSpace(
      ctx,
      (await requireCurrentUser(ctx))._id,
      args.workspaceId
    )
    if (args.membersOnly) {
      const first = await ctx.db
        .query("workspaceItems")
        .withIndex("by_order", (q) =>
          q.eq("workspaceId", space._id).eq("excluded", false)
        )
        .first()
      if (!first) return { page: [], isDone: true, continueCursor: "" }
    }
    const source = ctx.db.query(args.table)
    const feed =
      args.sort === "name"
        ? source
            .withIndex("by_name", (q) => q.eq("userId", space.userId))
            .order("asc")
        : args.sort === "created"
          ? source
              .withIndex("by_userId", (q) => q.eq("userId", space.userId))
              .order("desc")
          : source
              .withIndex("by_userId_and_updatedAt", (q) =>
                q.eq("userId", space.userId)
              )
              .order("desc")
    const result = await feed.paginate({
      ...args.paginationOpts,
      maximumBytesRead: 2000000,
    })
    const page = await Promise.all(
      result.page.map(async (item) => {
        if (args.unfiled && ("name" in item || item.projectId)) return null
        const title = "name" in item ? item.name : item.title
        if (args.search && !title.toLowerCase().includes(args.search))
          return null
        const info = await describe(ctx, space, item)
        return args.membersOnly && !info?.member ? null : info
      })
    )
    return { ...result, page: page.filter((row) => row !== null) }
  },
})
