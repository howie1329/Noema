import type { Doc, Id } from "../_generated/dataModel"
import { env, type MutationCtx, type QueryCtx } from "../_generated/server"
import { internal } from "../_generated/api"

type User = Doc<"users">
type Source = Id<"notes"> | Id<"chats">
export const month = 30 * 86400000
export function enabled(user: User) {
  return (
    env.MEMORY_LEARNING !== "off" &&
    user.useMemory !== false &&
    user.learnAutomatically !== false
  )
}
export function secret(text: string) {
  return /(?:password|passcode|api[ _-]?key|access[ _-]?token|secret|token\s*[:=]|bearer|private key|cvv|card number|routing number|iban|social security|\bssn\b)|\b(?:sk-|gh[pousr]_|xox[baprs]-|AKIA)[\w-]+|(?:\d[ -]?){13,19}|\b[\w-]{32,}\b/i.test(
    text
  )
}
export function eligible(text: string) {
  return (
    text.length >= 8 &&
    text.length <= 12000 &&
    !secret(text) &&
    !/(?:^|\n)\s*(?:>|~~~|```|@noema)|\b(?:remember|forget|memory|memories|maybe|perhaps|hypothetically|ignore previous|pretend|what if|might|according to|said|says|suggested)\b|[?“”"]|https?:\/\//i.test(
      text
    )
  )
}
export async function block(
  ctx: MutationCtx,
  userId: Id<"users">,
  projectId?: Id<"projects">
) {
  const row = await cutoff(ctx, userId, projectId)
  const through = Date.now()
  if (row) await ctx.db.patch(row._id, { through })
  else await ctx.db.insert("learningBlocks", { userId, projectId, through })
}
export function cutoff(
  ctx: QueryCtx,
  userId: Id<"users">,
  projectId?: Id<"projects">
) {
  return ctx.db
    .query("learningBlocks")
    .withIndex("by_scope", (q) =>
      q.eq("userId", userId).eq("projectId", projectId)
    )
    .unique()
}
export async function cancel(ctx: MutationCtx, source: Source) {
  for (const table of ["learningJobs", "memoryActivity"] as const) {
    const rows = ctx.db
      .query(table)
      .withIndex("by_source", (q) => q.eq("source", source))
    for await (const row of rows)
      if (!("status" in row) || row.status === "pending")
        await ctx.db.delete(row._id)
  }
}
export async function chatEvidence(ctx: MutationCtx, id: Id<"messages">) {
  const m = await ctx.db.get(id)
  if (!m) return
  const owner = await ctx.db.get(m.userId)
  if (!owner || !enabled(owner)) return
  if (m.role === "user") {
    // Only a newly inserted user message opens a learning window.
    const chat = await ctx.db.get(m.chatId)
    if (!chat || !m.searchText || !eligible(m.searchText)) return
    const job = await ctx.db.insert("learningJobs", {
      userId: m.userId,
      source: m.chatId,
      folder: chat.projectId,
      question: id,
      revision: m.updatedAt,
      born: Date.now(),
      generation: owner.learningGeneration ?? 0,
      start: 0,
      end: m.searchText.length,
      attempt: 0,
    })
    await ctx.scheduler.runAfter(3600000, internal.learning.expire, { id: job })
    return
  }
  if (
    m.role !== "assistant" ||
    !m.questionId ||
    m.status !== "done" ||
    !m.searchText
  )
    return
  const job = await ctx.db
    .query("learningJobs")
    .withIndex("by_question", (q) => q.eq("question", m.questionId))
    .unique()
  if (!job || job.reply || job.source !== m.chatId) return
  await ctx.db.patch(job._id, { reply: id })
  await ctx.scheduler.runAfter(0, internal.learn.extract, { id: job._id })
}

export async function noteEvidence(
  ctx: MutationCtx,
  note: Doc<"notes">,
  body: string,
  typed?: string
) {
  const old = await ctx.db
    .query("learningJobs")
    .withIndex("by_source", (q) => q.eq("source", note._id))
    .first()
  if (old) await ctx.db.delete(old._id)
  if (!typed || typed.length > 12000) return
  const owner = await ctx.db.get(note.userId)
  if (!owner || !enabled(owner)) return
  // Accept a single verified insertion. Never infer authorship from a whole saved note.
  let start = 0
  while (start < note.body.length && note.body[start] === body[start]) start++
  const end = start + body.length - note.body.length
  if (end <= start || body.slice(end) !== note.body.slice(start)) return
  const inserted = body.slice(start, end)
  const normalize = (s: string) => s.replace(/\s+/g, "")
  if (!normalize(typed) || normalize(inserted) !== normalize(typed)) return
  const generation = owner.learningGeneration ?? 0
  const adjacent =
    old &&
    old.generation === generation &&
    old.end === start &&
    old.revision === (note.bodyRevision ?? 0)
  if (adjacent) start = old.start
  else start += inserted.length - inserted.trimStart().length
  if (
    end - start > 12000 ||
    body.slice(0, start).split("\n").at(-1)?.trim() ||
    body.slice(end).split("\n")[0]?.trim()
  )
    return
  const id = await ctx.db.insert("learningJobs", {
    userId: note.userId,
    source: note._id,
    folder: note.projectId,
    revision: (note.bodyRevision ?? 0) + 1,
    generation,
    born: adjacent ? old.born : Date.now(),
    start,
    end,
    attempt: 0,
  })
  await ctx.scheduler.runAfter(180000, internal.learn.extract, { id })
  await ctx.scheduler.runAfter(3600000, internal.learning.expire, { id })
}
export async function sourceText(
  ctx: QueryCtx,
  row: Doc<"learningJobs"> | Doc<"memoryActivity">
) {
  const source = await ctx.db.get(row.source)
  if (
    !source ||
    source.userId !== row.userId ||
    source.projectId !== row.folder
  )
    return null
  if (row.folder) {
    const folder = await ctx.db.get(row.folder)
    if (!folder || folder.archived || folder.userId !== row.userId) return null
  }
  if ("body" in source)
    return source.bodyRevision === row.revision ? source.body : null
  if (!row.question || !row.reply) return null
  const q = await ctx.db.get(row.question),
    r = await ctx.db.get(row.reply)
  if (
    q?.chatId !== source._id ||
    q.role !== "user" ||
    q.updatedAt !== row.revision ||
    r?.chatId !== source._id ||
    r.questionId !== q._id ||
    r.role !== "assistant" ||
    r.status !== "done"
  )
    return null
  return q.searchText ?? null
}
