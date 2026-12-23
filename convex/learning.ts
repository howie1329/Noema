import { v, type Infer } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  mutation,
  query,
  internalMutation,
  type QueryCtx,
  type MutationCtx,
} from "./_generated/server"
import { requireCurrentUser } from "./lib/auth"
import {
  block,
  cancel,
  cutoff,
  eligible,
  enabled,
  month,
  secret,
  sourceText,
} from "./lib/learning"
import { proposal, scope, sourceId } from "./lib/learning_fields"
import { find, write } from "./memory"

type Job = Doc<"learningJobs">
type Activity = Doc<"memoryActivity">
const jobId = v.id("learningJobs")
const activityId = v.id("memoryActivity")
export const setEnabled = mutation({
  args: { enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await requireCurrentUser(ctx)
    if ((user.learnAutomatically !== false) !== args.enabled)
      await ctx.db.patch(user._id, {
        learnAutomatically: args.enabled,
        learningGeneration: (user.learningGeneration ?? 0) + 1,
      })
    return null
  },
})
export const expire = internalMutation({
  args: { id: v.union(jobId, activityId) },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    if (await ctx.db.get(id)) await ctx.db.delete(id)
    return null
  },
})

async function valid(ctx: QueryCtx, row: Job | Activity) {
  const user = await ctx.db.get(row.userId)
  if (
    !user ||
    !enabled(user) ||
    (user.learningGeneration ?? 0) !== row.generation
  )
    return null
  const text = await sourceText(ctx, row)
  if (!text) return null
  return "start" in row ? text.slice(row.start, row.end) : text
}
function excerpt(doc: Doc<"memoryDocuments"> | null, text: string) {
  const terms = new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu))
  return (doc?.body ?? "")
    .split("\n")
    .filter((l) => l.trim() && l.length <= 300 && !secret(l))
    .map((line) => ({
      line,
      score:
        line
          .toLowerCase()
          .match(/[\p{L}\p{N}]+/gu)
          ?.filter((w) => terms.has(w)).length ?? 0,
    }))
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((x) => x.line)
}
const revisions = { personal: v.number(), folder: v.number() }
export const reserve = internalMutation({
  args: { id: jobId },
  returns: v.union(
    v.null(),
    v.object({
      ...revisions,
      text: v.string(),
      personalLines: v.array(v.string()),
      folderLines: v.array(v.string()),
      hasFolder: v.boolean(),
      note: v.boolean(),
      attempt: v.number(),
    })
  ),
  handler: async (ctx, { id }) => {
    const job = await ctx.db.get(id)
    if (!job || job.attempt >= 2) return null
    const text = await valid(ctx, job)
    if (!text || !eligible(text)) return null
    const personalCutoff = await cutoff(ctx, job.userId)
    const folderCutoff = job.folder
      ? await cutoff(ctx, job.userId, job.folder)
      : null
    if (
      personalCutoff &&
      personalCutoff.through >= job.born &&
      (!job.folder || (folderCutoff && folderCutoff.through >= job.born))
    )
      return null
    const day = Math.floor(Date.now() / 86400000)
    const bucket = await ctx.db
      .query("learningLimits")
      .withIndex("by_user", (q) => q.eq("userId", job.userId))
      .unique()
    const calls = bucket?.day === day ? bucket.calls : 0
    if (calls >= 50) return null
    if (bucket) await ctx.db.patch(bucket._id, { day, calls: calls + 1 })
    else
      await ctx.db.insert("learningLimits", {
        userId: job.userId,
        day,
        calls: 1,
      })
    await ctx.db.patch(id, { attempt: job.attempt + 1 })
    const personal = await find(ctx, job.userId)
    const folder = job.folder ? await find(ctx, job.userId, job.folder) : null
    return {
      text,
      attempt: job.attempt + 1,
      note: !job.question,
      hasFolder: !!job.folder,
      personal: personal?.revision ?? 0,
      folder: folder?.revision ?? 0,
      personalLines: excerpt(personal, text),
      folderLines: excerpt(folder, text),
    }
  },
})
async function tracked(
  ctx: QueryCtx,
  doc: Doc<"memoryDocuments"> | null,
  line: string
) {
  if (!doc || !line) return null
  return ctx.db
    .query("learnedFacts")
    .withIndex("by_document_line", (q) =>
      q.eq("documentId", doc._id).eq("line", line)
    )
    .first()
}
async function link(
  ctx: MutationCtx,
  factId: Id<"learnedFacts">,
  source: Job["source"]
) {
  const existing = await ctx.db
    .query("memoryLinks")
    .withIndex("by_fact", (q) => q.eq("factId", factId).eq("source", source))
    .first()
  if (!existing) await ctx.db.insert("memoryLinks", { factId, source })
}
async function apply(ctx: MutationCtx, row: Activity, reviewed: boolean) {
  const { userId, projectId, before, after } = row
  const doc = await find(ctx, userId, projectId)
  // Reviews recheck the exact target below. Manual changes also advance the scope cutoff.
  if (!reviewed && (doc?.revision ?? 0) !== row.memoryRevision) return false
  const lines = doc?.body ? doc.body.split("\n") : []
  if (lines.includes(after)) return false
  const fact = await tracked(ctx, doc, before)
  if (before) {
    const pos = lines.indexOf(before)
    if (
      pos < 0 ||
      pos !== lines.lastIndexOf(before) ||
      (!reviewed && (!fact || fact.protected))
    )
      return false
    lines[pos] = after
  } else lines.push(after)
  const body = lines.join("\n")
  if (body.length > 64000) return false
  const result = await write(ctx, userId, projectId, doc, body, {}, true)
  if (typeof result === "string") return false
  const saved = await find(ctx, userId, projectId)
  if (!saved) throw new Error("Missing memory")
  const factId =
    fact?._id ??
    (await ctx.db.insert("learnedFacts", {
      documentId: saved._id,
      line: after,
      protected: reviewed,
    }))
  if (fact)
    await ctx.db.patch(fact._id, {
      line: after,
      protected: reviewed || fact.protected,
    })
  await link(ctx, factId, row.source)
  await ctx.db.patch(row._id, { status: "applied", changeId: result.changeId })
  return true
}

type Proposal = Infer<typeof proposal>
function unscoped(p: Proposal, job: Job) {
  return p.scope === "folder" && !job.folder
}
export function assess(p: Proposal, text: string) {
  const fact = p.fact.trim()
  if (
    !fact ||
    fact.length > 280 ||
    !p.quote
      .toLowerCase()
      .match(/[\p{L}\p{N}]{3,}/gu)
      ?.some((word) => fact.toLowerCase().includes(word)) ||
    /[\r\n<>]/.test(fact) ||
    secret(fact) ||
    !p.quote.trim() ||
    !text.includes(p.quote) ||
    !eligible(p.quote)
  )
    return null
  const explicit =
    /\b(?:I|my|we|our|decided|decision|chosen|agreed|confirmed)\b/i.test(
      p.quote
    )
  const uncertainScope =
    p.scope === "personal" &&
    /\b(?:project|folder|we|our|team|workspace)\b/i.test(p.quote)
  const sensitive =
    p.sensitive ||
    /\b(?:salary|income|debt|medical|diagnos\w*|health|medication|religion|politic\w*|sexual\w*|address|phone|bank|pregnan\w*)\b|@/i.test(
      text + " " + fact
    )
  return {
    line: "- " + fact.replace(/^[-*] /, ""),
    review:
      uncertainScope || !explicit || sensitive || p.operation === "review",
  }
}
export const finish = internalMutation({
  args: { id: jobId, ...revisions, proposals: v.array(proposal) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const job = await ctx.db.get(args.id)
    if (!job) return null
    const text = await valid(ctx, job)
    if (!text || !eligible(text) || !job.attempt) return null
    const scopes = new Set(args.proposals.map((p) => p.scope))
    for (const s of scopes) {
      const project = s === "folder" ? job.folder : undefined
      const doc = await find(ctx, job.userId, project)
      if ((doc?.revision ?? 0) !== args[s]) {
        if (job.attempt === 1)
          await ctx.scheduler.runAfter(0, internal.learn.extract, {
            id: job._id,
          })
        return null
      }
    }
    await ctx.db.delete(job._id)
    for (const p of args.proposals.slice(0, 3)) {
      const decision = assess(p, text)
      if (!decision) continue
      const projectId = p.scope === "folder" ? job.folder : undefined
      const blocked = await cutoff(ctx, job.userId, projectId)
      if (blocked && job.born <= blocked.through) continue
      const doc = unscoped(p, job)
        ? null
        : await find(ctx, job.userId, projectId)
      const lines = doc?.body.split("\n") ?? []
      const same = lines.find(
        (l) => l.trim().toLowerCase() === decision.line.toLowerCase()
      )
      if (p.previous && !excerpt(doc, text).includes(p.previous)) continue
      if (same || p.operation === "duplicate") {
        const fact = await tracked(ctx, doc, same || p.previous)
        if (fact && !fact.protected) await link(ctx, fact._id, job.source)
        continue
      }
      const before = p.previous
      const target = await tracked(ctx, doc, before)
      const unfiled = unscoped(p, job)
      const review =
        decision.review ||
        unfiled ||
        (!!before &&
          (!target || target.protected || p.operation !== "update")) ||
        (!before && p.operation === "update")
      const id = await ctx.db.insert("memoryActivity", {
        userId: job.userId,
        source: job.source,
        question: job.question,
        reply: job.reply,
        revision: job.revision,
        folder: job.folder,
        born: job.born,
        generation: job.generation,
        projectId,
        before,
        after: decision.line,
        memoryRevision: doc?.revision ?? 0,
        status: "pending",
        needsFolder: unfiled,
      })
      await ctx.scheduler.runAfter(month, internal.learning.expire, { id })
      const row = await ctx.db.get(id)
      if (row && !review) await apply(ctx, row, false)
    }
    return null
  },
})

export const review = mutation({
  args: {
    id: activityId,
    accept: v.boolean(),
    destination: v.optional(v.id("projects")),
  },
  returns: v.boolean(),
  handler: async (ctx, { id, accept, destination }) => {
    const user = await requireCurrentUser(ctx)
    const row = await ctx.db.get(id)
    if (
      !row ||
      row.userId !== user._id ||
      row.status !== "pending" ||
      row._creationTime + month <= Date.now()
    )
      return false
    if (!accept) {
      await ctx.db.delete(id)
      await block(ctx, user._id, row.projectId)
      return true
    }
    if (!(await valid(ctx, row))) return false
    const guard = await cutoff(ctx, user._id, row.projectId)
    if (guard && guard.through >= row.born) return false
    if (row.needsFolder) {
      if (!destination || row.before) return false
      const blocked = await cutoff(ctx, user._id, destination)
      if (blocked && blocked.through >= row.born) return false
      const folder = await ctx.db.get(destination)
      if (!folder || folder.userId !== user._id || folder.archived) return false
      const doc = await find(ctx, user._id, destination)
      const moved = {
        ...row,
        projectId: destination,
        memoryRevision: doc?.revision ?? 0,
      }
      if (!(await apply(ctx, moved, true))) return false
      await ctx.db.patch(id, { projectId: destination, needsFolder: false })
      return true
    }
    return apply(ctx, row, true)
  },
})
export const activity = query({
  args: { projectId: scope },
  returns: v.array(
    v.object({
      id: activityId,
      before: v.string(),
      after: v.string(),
      pending: v.boolean(),
      needsFolder: v.boolean(),
      undone: v.boolean(),
      changeId: v.optional(v.id("memoryChanges")),
      when: v.number(),
      source: v.union(
        v.null(),
        v.object({
          kind: v.union(v.literal("chat"), v.literal("note")),
          id: sourceId,
          title: v.string(),
        })
      ),
    })
  ),
  handler: async (ctx, { projectId }) => {
    const user = await requireCurrentUser(ctx)
    if (projectId) {
      const folder = await ctx.db.get(projectId)
      if (!folder || folder.userId !== user._id || folder.archived) return []
    }
    const recent = (status: "applied" | "pending") =>
      ctx.db
        .query("memoryActivity")
        .withIndex("by_status", (q) =>
          q
            .eq("userId", user._id)
            .eq("projectId", projectId ?? undefined)
            .eq("status", status)
        )
        .order("desc")
        .take(40)
    const rows = [...(await recent("pending")), ...(await recent("applied"))]
    const guard = await cutoff(ctx, user._id, projectId ?? undefined)
    const results = []
    for (const row of rows) {
      if (
        row._creationTime + month <= Date.now() ||
        (row.status === "pending" &&
          (row.generation !== (user.learningGeneration ?? 0) ||
            (guard && guard.through >= row.born)))
      )
        continue
      const item = await ctx.db.get(row.source)
      const edit = row.changeId ? await ctx.db.get(row.changeId) : null
      results.push({
        id: row._id,
        before: row.before,
        after: row.after,
        pending: row.status === "pending",
        needsFolder: !!row.needsFolder,
        when: row._creationTime,
        changeId: row.changeId,
        undone: !!edit?.undone,
        source:
          item && item.userId === user._id
            ? {
                kind: "body" in item ? ("note" as const) : ("chat" as const),
                id: item._id,
                title: item.title,
              }
            : null,
      })
    }
    return results
  },
})
async function linked(
  ctx: QueryCtx,
  userId: Id<"users">,
  source: Job["source"]
) {
  const item = await ctx.db.get(source)
  if (!item || item.userId !== userId) throw new Error("Source unavailable")
  const rows = []
  const documents = new Map<Id<"memoryDocuments">, Doc<"memoryDocuments">>()
  for await (const ref of ctx.db
    .query("memoryLinks")
    .withIndex("by_source", (q) => q.eq("source", source))) {
    const fact = await ctx.db.get(ref.factId)
    if (!fact) continue
    const doc =
      documents.get(fact.documentId) ?? (await ctx.db.get(fact.documentId))
    if (!doc || doc.userId !== userId) continue
    documents.set(doc._id, doc)
    const refs = await ctx.db
      .query("memoryLinks")
      .withIndex("by_fact", (q) => q.eq("factId", fact._id))
      .take(2)
    const reason =
      fact.protected || !doc.body.split("\n").includes(fact.line)
        ? "edited"
        : refs.length > 1 || fact.retained
          ? "shared"
          : "remove"
    rows.push({ ref, fact, doc, reason })
  }
  return rows
}
type Links = Awaited<ReturnType<typeof linked>>
function preview(rows: Links) {
  return {
    token: JSON.stringify(
      rows.map((r) => [r.ref._id, r.doc.revision, r.reason])
    ),
    kept: rows
      .filter((r) => r.reason !== "remove")
      .map((r) => ({ id: r.fact._id, line: r.fact.line, reason: r.reason })),
    remove: rows.filter((r) => r.reason === "remove").length,
    edited: rows.filter((r) => r.reason === "edited").length,
    shared: rows.filter((r) => r.reason === "shared").length,
  }
}
export const deletionPreview = query({
  args: { source: sourceId },
  returns: v.object({
    token: v.string(),
    kept: v.array(
      v.object({
        id: v.id("learnedFacts"),
        line: v.string(),
        reason: v.string(),
      })
    ),
    remove: v.number(),
    edited: v.number(),
    shared: v.number(),
  }),
  handler: async (ctx, { source }) =>
    preview(await linked(ctx, (await requireCurrentUser(ctx))._id, source)),
})
export async function unlink(
  ctx: MutationCtx,
  userId: Id<"users">,
  source: Job["source"],
  token?: string
) {
  const rows = await linked(ctx, userId, source)
  if (token !== undefined && preview(rows).token !== token)
    throw new Error("Memory changed. Review deletion again.")
  await cancel(ctx, source)
  const removals = new Map<Doc<"memoryDocuments">, Set<string>>()
  for (const { ref, fact, reason, doc } of rows) {
    await ctx.db.delete(ref._id)
    if (token !== undefined && reason === "remove") {
      const lines = removals.get(doc) ?? new Set<string>()
      lines.add(fact.line)
      removals.set(doc, lines)
      await ctx.db.delete(fact._id)
    } else if (token === undefined)
      await ctx.db.patch(fact._id, { retained: true })
  }
  for (const [doc, lines] of removals) {
    const body = doc.body
      .split("\n")
      .filter((line) => !lines.has(line))
      .join("\n")
    await write(ctx, userId, doc.projectId, doc, body, {}, true)
    await block(ctx, userId, doc.projectId)
  }
}
