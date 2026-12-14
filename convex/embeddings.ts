import { invalidateSearch } from "./lib/search_revision"
import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Id } from "./_generated/dataModel"
import {
  internalMutation,
  internalQuery,
  type QueryCtx,
} from "./_generated/server"
import { MODEL, VERSION, embeddingInput } from "./lib/embedding_config"
import {
  findEmbedding,
  removeEmbedding,
  scheduleEmbedding,
} from "./lib/embedding_jobs"

const id = v.id("noteEmbeddings")
const retries = [30_000, 120_000, 600_000]

async function current(ctx: QueryCtx, id: Id<"noteEmbeddings">) {
  const row = await ctx.db.get("noteEmbeddings", id)
  if (
    row?.status !== "pending" ||
    row.model !== MODEL ||
    row.version !== VERSION
  )
    return null
  const note = await ctx.db.get("notes", row.noteId)
  if (!note || note.userId !== row.userId) return null
  return { row, note }
}

export const load = internalQuery({
  args: { id },
  returns: v.union(
    v.null(),
    v.object({ noteId: v.id("notes"), input: v.string(), attempt: v.number() }),
  ),
  handler: async (ctx, { id }) => {
    const job = await current(ctx, id)
    if (!job) return null
    return {
      noteId: job.row.noteId,
      input: embeddingInput(job.note),
      attempt: job.row.attempts + 1,
    }
  },
})

export const finish = internalMutation({
  args: {
    id,
    attempt: v.number(),
    result: v.union(
      v.object({ embedding: v.array(v.float64()), contentHash: v.string() }),
      v.object({
        error: v.string(),
        transient: v.boolean(),
        retryAfter: v.optional(v.number()),
      }),
    ),
  },
  returns: v.string(),
  handler: async (ctx, { id, attempt, result }): Promise<string> => {
    const job = await current(ctx, id)
    if (!job || job.row.attempts + 1 !== attempt) return "superseded"
    const common = { updatedAt: Date.now(), attempts: attempt }
    if ("embedding" in result) {
      await ctx.db.patch("noteEmbeddings", id, {
        ...common,
        ...result,
        status: "ready",
        scheduledJobId: undefined,
        lastError: undefined,
      })
      await invalidateSearch(ctx,job.row.userId)
      return "ready"
    }
    const delay = retries[attempt - 1]
    const scheduledJobId =
      result.transient && delay !== undefined
        ? await ctx.scheduler.runAfter(
            Math.max(delay, result.retryAfter ?? 0),
            internal.generateEmbedding.generate,
            { id },
          )
        : undefined
    const status = scheduledJobId ? "pending" : "failed"
    await ctx.db.patch("noteEmbeddings", id, {
      ...common,
      lastError: result.error,
      scheduledJobId,
      status,
    })
    return status
  },
})

// The same resumable scan repairs interrupted jobs and migrates old model versions.
export const backfill = internalMutation({
  args: {
    cursor: v.optional(v.string()),
    recoverOnly: v.optional(v.boolean()),
  },
  returns: v.number(),
  handler: async (ctx, { cursor, recoverOnly = false }): Promise<number> => {
    const batch = await ctx.db.query("notes").paginate({
      cursor: cursor ?? null,
      numItems: 25,
      maximumBytesRead: 4_000_000,
    })
    let count = 0
    for (const note of batch.page) {
      const row = await findEmbedding(ctx, note._id)
      const outdated =
        !row ||
        row.model !== MODEL ||
        row.version !== VERSION ||
        row.userId !== note.userId
      if (outdated && recoverOnly) continue
      if (!outdated) {
        if (row.status === "ready") continue
        if (row.status === "pending") {
          if (row.updatedAt > Date.now() - 1_800_000) continue
          const job =
            row.scheduledJobId &&
            (await ctx.db.system.get(
              "_scheduled_functions",
              row.scheduledJobId,
            ))
          if (job?.state.kind === "pending" || job?.state.kind === "inProgress")
            continue
        }
      }
      if (row?.status === "ready") await invalidateSearch(ctx,row.userId)
      if (row) await removeEmbedding(ctx, note._id, row)
      if (!embeddingInput(note)) continue
      await scheduleEmbedding(ctx, note._id, note, count * 1000)
      count++
    }
    if (!batch.isDone) {
      await ctx.scheduler.runAfter(
        Math.max(count, 1) * 1000,
        internal.embeddings.backfill,
        {
          cursor: batch.continueCursor,
          recoverOnly,
        },
      )
    }
    return count
  },
})
