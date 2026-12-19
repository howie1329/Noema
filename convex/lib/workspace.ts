import { v } from "convex/values"
import type { Id } from "../_generated/dataModel"
import type { QueryCtx, MutationCtx } from "../_generated/server"

export const itemId = v.union(v.id("notes"), v.id("chats"), v.id("projects"))
export type ItemId = Id<"notes" | "chats" | "projects">
type Space = Id<"workspaces">

export async function ownedSpace(
  ctx: QueryCtx,
  userId: Id<"users">,
  id: Space
) {
  const space = await ctx.db.get(id)
  if (!space || space.userId !== userId)
    throw new Error("Workspace unavailable")
  return space
}
export function membership(ctx: QueryCtx, workspaceId: Space, id: ItemId) {
  return ctx.db
    .query("workspaceItems")
    .withIndex("by_item", (q) =>
      q.eq("itemId", id).eq("workspaceId", workspaceId)
    )
    .unique()
}
export async function join(
  ctx: MutationCtx,
  userId: Id<"users">,
  workspaceId: Space,
  id: ItemId
) {
  await ownedSpace(ctx, userId, workspaceId)
  const item = await ctx.db.get(id)
  if (!item || item.userId !== userId) throw new Error("Item unavailable")
  const row = await membership(ctx, workspaceId, id)
  if (row && !row.excluded) return row
  const first = await ctx.db
    .query("workspaceItems")
    .withIndex("by_order", (q) =>
      q.eq("workspaceId", workspaceId).eq("excluded", false)
    )
    .first()
  const fields = {
    workspaceId,
    itemId: id,
    order: (first?.order ?? 0) - 1024,
    excluded: false,
  }
  if (row) {
    await ctx.db.patch(row._id, fields)
    return { ...row, ...fields }
  }
  const _id = await ctx.db.insert("workspaceItems", fields)
  return { ...fields, _id }
}
export async function clearMemberships(ctx: MutationCtx, id: ItemId) {
  for await (const row of ctx.db
    .query("workspaceItems")
    .withIndex("by_item", (q) => q.eq("itemId", id)))
    await ctx.db.delete(row._id)
}
// The original workspace keeps the account's existing shortcut record.
export async function preferences(
  ctx: QueryCtx,
  userId: Id<"users">,
  workspaceId?: Space
) {
  const key =
    workspaceId && !(await ownedSpace(ctx, userId, workspaceId)).isDefault
      ? workspaceId
      : undefined
  return ctx.db
    .query("sidebarPreferences")
    .withIndex("by_userId", (q) =>
      q.eq("userId", userId).eq("workspaceId", key)
    )
    .unique()
}
