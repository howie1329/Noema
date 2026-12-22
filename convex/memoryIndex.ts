import { v } from "convex/values"
import { internal } from "./_generated/api"
import {
  internalMutation,
  internalQuery,
  type QueryCtx,
} from "./_generated/server"
import type { Id } from "./_generated/dataModel"
import { job, key } from "./lib/memory_sections"
type Job = {
  documentId: Id<"memoryDocuments">
  revision: number
  generation: number
}

async function active(ctx: QueryCtx, args: Job) {
  const doc = await ctx.db.get(args.documentId)
  if (
    !doc ||
    !doc.body ||
    doc.revision !== args.revision ||
    doc.indexedKey === key(doc)
  )
    return null
  const user = await ctx.db.get(doc.userId)
  if (
    !user ||
    user.useMemory === false ||
    (user.memoryGeneration ?? 0) !== args.generation
  )
    return null
  if (doc.projectId) {
    const project = await ctx.db.get(doc.projectId)
    if (!project || project.archived || project.userId !== doc.userId)
      return null
  }
  return doc
}
function entries(ctx: QueryCtx, id: Id<"memoryDocuments">) {
  // 64k characters, minimum 400 per non-final section.
  return ctx.db
    .query("memoryEntries")
    .withIndex("by_documentId", (q) => q.eq("documentId", id))
    .take(162)
}
export const load = internalQuery({
  args: job,
  returns: v.union(
    v.null(),
    v.object({ body: v.string(), hashes: v.array(v.string()) })
  ),
  handler: async (ctx, args) => {
    const doc = await active(ctx, args)
    if (!doc) return null
    return {
      body: doc.body,
      hashes: doc.indexedKey
        ? (await entries(ctx, doc._id)).map((e) => e.hash)
        : [],
    }
  },
})
export const pending = internalQuery({
  args: job,
  returns: v.boolean(),
  handler: async (ctx, args) => !!(await active(ctx, args)),
})
export const publish = internalMutation({
  args: {
    ...job,
    parts: v.array(
      v.object({
        hash: v.string(),
        heading: v.string(),
        start: v.number(),
        end: v.number(),
        embedding: v.optional(v.array(v.float64())),
      })
    ),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const doc = await active(ctx, args)
    if (!doc) return null
    const old = await entries(ctx, doc._id)
    const reuse = new Map(old.map((e) => [e.hash, e.embedding]))
    for (const part of args.parts) {
      const embedding = part.embedding ?? reuse.get(part.hash)
      if (!embedding) throw new Error("Missing memory vector")
      await ctx.db.insert("memoryEntries", {
        ...part,
        embedding,
        key: key(doc),
        documentId: doc._id,
        userId: doc.userId,
        projectId: doc.projectId,
      })
    }
    for (const row of old) await ctx.db.delete(row._id)
    await ctx.db.patch(doc._id, { indexedKey: key(doc) })
    return null
  },
})
export const clear = internalMutation({
  args: { documentId: job.documentId, revision: job.revision },
  returns: v.null(),
  handler: async (ctx, args) => {
    const doc = await ctx.db.get(args.documentId)
    if (doc && doc.revision === args.revision && !doc.body) {
      for (const row of await entries(ctx, doc._id))
        await ctx.db.delete(row._id)
      await ctx.db.patch(doc._id, { indexedKey: undefined })
    }
    return null
  },
})
export const rebuild = internalMutation({
  args: {
    userId: v.optional(v.id("users")),
    cursor: v.optional(v.string()),
    force: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const table = ctx.db.query("memoryDocuments")
    const rows = args.userId
      ? table.withIndex("by_scope", (q) => q.eq("userId", args.userId!))
      : table
    const page = await rows.paginate({
      numItems: 16,
      cursor: args.cursor ?? null,
    })
    for (const doc of page.page) {
      if (!doc.body || (!args.force && doc.indexedKey === key(doc))) continue
      const user = await ctx.db.get(doc.userId)
      if (!user || user.useMemory === false) continue
      if (args.force) await ctx.db.patch(doc._id, { indexedKey: undefined })
      await ctx.scheduler.runAfter(0, internal.generateEmbedding.indexMemory, {
        documentId: doc._id,
        revision: doc.revision,
        generation: user.memoryGeneration ?? 0,
      })
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.memoryIndex.rebuild, {
        ...args,
        cursor: page.continueCursor,
      })
    return null
  },
})
