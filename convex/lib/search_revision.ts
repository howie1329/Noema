import type { Id } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"

export function revisionFor(ctx: QueryCtx, userId: Id<"users">) {
  return ctx.db
    .query("searchRevisions")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique()
}

export async function invalidateSearch(ctx: MutationCtx, userId: Id<"users">) {
  const row = await revisionFor(ctx, userId)
  if (row) await ctx.db.patch(row._id, { revision: row.revision + 1 })
  else await ctx.db.insert("searchRevisions", { userId, revision: 1 })
}
