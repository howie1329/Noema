import { invalidateSearch } from "./lib/search_revision"
import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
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
    v.object({ noteId: v.id("notes"), input: v.string(), attempt: v.number() })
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
      })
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
      await invalidateSearch(ctx, job.row.userId)
      return "ready"
    }
    const delay = retries[attempt - 1]
    const scheduledJobId =
      result.transient && delay !== undefined
        ? await ctx.scheduler.runAfter(
            Math.max(delay, result.retryAfter ?? 0),
            internal.generateEmbedding.generate,
            { id }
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
              row.scheduledJobId
            ))
          if (job?.state.kind === "pending" || job?.state.kind === "inProgress")
            continue
        }
      }
      if (row?.status === "ready") await invalidateSearch(ctx, row.userId)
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
        }
      )
    }
    return count
  },
})

export async function refreshExchange(
  ctx: MutationCtx,
  id: Id<"messages">,
  previous?: Doc<"messages">
) {
  const message = await ctx.db.get(id)
  if (
    !message ||
    (previous?.searchText === message.searchText &&
      previous?.role === message.role)
  )
    return
  const answers =
    previous?.role === "user"
      ? await ctx.db
          .query("messages")
          .withIndex("by_question", (q) => q.eq("questionId", id))
          .collect()
      : []
  if (message.questionId) answers.push(message)
  for (const answer of answers) {
    const old = await ctx.db
      .query("chatEmbeddings")
      .withIndex("by_answer", (q) => q.eq("answerId", answer._id))
      .unique()
    if (old) await ctx.db.delete(old._id)
    if (answer.role !== "assistant" || !answer.searchText || !answer.questionId)
      continue
    const question = await ctx.db.get(answer.questionId)
    if (
      question?.role !== "user" ||
      !question.searchText ||
      question.chatId !== answer.chatId ||
      question.userId !== answer.userId
    )
      continue
    const job = await ctx.db.insert("chatEmbeddings", {
      projectId: (await ctx.db.get(answer.chatId))?.projectId,
      userId: answer.userId,
      chatId: answer.chatId,
      answerId: answer._id,
      model: MODEL,
      version: VERSION,
      status: "pending",
      attempt: 0,
    })
    await ctx.scheduler.runAfter(0, internal.generateEmbedding.exchange, {
      id: job,
    })
  }
  if (answers.length) await invalidateSearch(ctx, message.userId)
}

const exchangeId = v.id("chatEmbeddings")
export const loadExchange = internalQuery({
  args: { id: exchangeId },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id)
    if (
      row?.status !== "pending" ||
      row.model !== MODEL ||
      row.version !== VERSION
    )
      return null
    const answer = await ctx.db.get(row.answerId)
    const question = answer?.questionId
      ? await ctx.db.get(answer.questionId)
      : null
    if (
      !answer?.searchText ||
      !question?.searchText ||
      answer.chatId !== row.chatId ||
      question.chatId !== row.chatId ||
      answer.userId !== row.userId ||
      question.userId !== row.userId
    )
      return null
    return embeddingInput({
      title: question.searchText,
      body: answer.searchText,
    })
  },
})
export const finishExchange = internalMutation({
  args: { id: exchangeId, embedding: v.optional(v.array(v.float64())) },
  returns: v.null(),
  handler: async (ctx, { id, embedding }) => {
    const row = await ctx.db.get(id)
    if (row?.status !== "pending") return null
    if (embedding) {
      await ctx.db.patch(id, { embedding, status: "ready" })
      await invalidateSearch(ctx, row.userId)
    } else {
      const delay = retries[row.attempt]
      await ctx.db.patch(id, {
        attempt: row.attempt + 1,
        status: delay ? "pending" : "failed",
      })
      if (delay)
        await ctx.scheduler.runAfter(
          delay,
          internal.generateEmbedding.exchange,
          { id }
        )
    }
    return null
  },
})

// A move only changes index metadata. Re-read the parent on every page so
// overlapping moves and a running backfill converge on the latest placement.
export const syncScope = internalMutation({
  args: {
    chatId: v.optional(v.id("chats")),
    cursor: v.optional(v.string()),
    notes: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, { chatId, cursor, notes }) => {
    const options = {
      cursor: cursor ?? null,
      numItems: 50,
      maximumBytesRead: 3000000,
    }
    if (notes) {
      const page = await ctx.db.query("notes").paginate(options)
      for (const note of page.page) {
        const row = await findEmbedding(ctx, note._id)
        if (row && row.projectId !== note.projectId)
          await ctx.db.patch(row._id, { projectId: note.projectId })
      }
      await ctx.scheduler.runAfter(
        0,
        internal.embeddings.syncScope,
        page.isDone ? {} : { notes: true, cursor: page.continueCursor }
      )
      return null
    }
    const rows = ctx.db.query("messages")
    const page = await (
      chatId ? rows.withIndex("by_chatId", (q) => q.eq("chatId", chatId)) : rows
    ).paginate(options)
    for (const message of page.page) {
      const chat = await ctx.db.get(message.chatId)
      if (!chat) continue
      const { projectId } = chat
      if (message.projectId !== projectId)
        await ctx.db.patch(message._id, { projectId })
      if (message.role !== "assistant") continue
      const vector = await ctx.db
        .query("chatEmbeddings")
        .withIndex("by_answer", (q) => q.eq("answerId", message._id))
        .unique()
      if (vector && vector.projectId !== projectId)
        await ctx.db.patch(vector._id, { projectId })
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.embeddings.syncScope, {
        chatId,
        cursor: page.continueCursor,
      })
    return null
  },
})
