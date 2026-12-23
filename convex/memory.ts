import { block } from "./lib/learning"
import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { QUIET_MS } from "./lib/embedding_config"
import { requireCurrentUser } from "./lib/auth"
import { requireOwnedProject } from "./lib/project_assign"

const retention = 30 * 86400000
const scope = v.union(v.null(), v.id("projects"))
const snapshot = v.object({ body: v.string(), revision: v.number() })
const result = v.union(
  v.literal("conflict"),
  v.literal("unchanged"),
  v.object({
    revision: v.number(),
    changeId: v.id("memoryChanges"),
  })
)

export function find(
  ctx: QueryCtx,
  userId: Id<"users">,
  projectId?: Id<"projects">
) {
  return ctx.db
    .query("memoryDocuments")
    .withIndex("by_scope", (q) =>
      q.eq("userId", userId).eq("projectId", projectId)
    )
    .unique()
}
function current(doc: Doc<"memoryDocuments"> | null) {
  return { body: doc?.body ?? "", revision: doc?.revision ?? 0 }
}

export const get = query({
  args: { projectId: scope },
  returns: v.union(snapshot, v.null()),
  handler: async (ctx, { projectId }) => {
    const user = await requireCurrentUser(ctx)
    if (
      projectId &&
      (await requireOwnedProject(ctx, projectId, user._id)).archived
    )
      return null
    return current(await find(ctx, user._id, projectId ?? undefined))
  },
})

export const setEnabled = mutation({
  args: { enabled: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { enabled }) => {
    const user = await requireCurrentUser(ctx)
    if ((user.useMemory !== false) === enabled) return null
    await ctx.db.patch(user._id, {
      useMemory: enabled,
      learningGeneration: (user.learningGeneration ?? 0) + 1,
      memoryGeneration: (user.memoryGeneration ?? 0) + 1,
    })
    if (enabled)
      await ctx.scheduler.runAfter(0, internal.memoryIndex.rebuild, {
        userId: user._id,
      })
    return null
  },
})

export const context = query({
  args: { source: v.union(v.id("notes"), v.id("chats")) },
  returns: v.union(
    v.null(),
    v.object({
      personal: snapshot,
      folder: v.union(snapshot, v.null()),
      projectId: scope,
    })
  ),
  handler: async (ctx, { source }) => {
    const user = await requireCurrentUser(ctx)
    const item = await ctx.db.get(source)
    if (!item || item.userId !== user._id || user.useMemory === false)
      return null
    const project =
      item.projectId &&
      (await requireOwnedProject(ctx, item.projectId, user._id))
    const projectId = project && !project.archived ? project._id : null
    return {
      personal: current(await find(ctx, user._id)),
      projectId,
      folder: projectId ? current(await find(ctx, user._id, projectId)) : null,
    }
  },
})

const lines = (body: string) => (body ? body.split("\n") : [])

export async function write(
  ctx: MutationCtx,
  userId: Id<"users">,
  projectId: Id<"projects"> | undefined,
  doc: Doc<"memoryDocuments"> | null,
  body: string,
  origin: { chatId?: Id<"chats">; undoOf?: Id<"memoryChanges"> },
  automatic = false
) {
  if (!body.trim()) body = ""
  const previous = current(doc)
  if (previous.body === body) return "unchanged" as const
  if (body.length > 64000) throw new Error("Memory exceeds 64,000 characters")
  const fields = {
    body,
    revision: previous.revision + 1,
    updatedAt: Date.now(),
  }
  const documentId = doc
    ? doc._id
    : await ctx.db.insert("memoryDocuments", { userId, projectId, ...fields })
  if (doc) await ctx.db.patch(doc._id, fields)
  const user = await ctx.db.get(userId)
  if (!body)
    await ctx.scheduler.runAfter(0, internal.memoryIndex.clear, {
      documentId,
      revision: fields.revision,
    })
  else if (user && user.useMemory !== false)
    await ctx.scheduler.runAfter(
      QUIET_MS,
      internal.generateEmbedding.indexMemory,
      {
        documentId,
        revision: fields.revision,
        generation: user.memoryGeneration ?? 0,
      }
    )
  if (!automatic) {
    await block(ctx, userId, projectId)
    if (doc) {
      const next = lines(body)
      for await (const fact of ctx.db
        .query("learnedFacts")
        .withIndex("by_document_line", (q) => q.eq("documentId", doc._id))) {
        if (
          fact.line &&
          (!next.includes(fact.line) ||
            next.indexOf(fact.line) !== next.lastIndexOf(fact.line))
        )
          await ctx.db.patch(fact._id, { protected: true, line: "" })
      }
    }
  }
  // Store only the changed lines. Later changes can shift their position.
  const before = lines(previous.body),
    after = lines(body)
  let start = 0
  while (start < before.length && before[start] === after[start]) start++
  while (
    before.length > start &&
    after.length > start &&
    before.at(-1) === after.at(-1)
  ) {
    before.pop()
    after.pop()
  }
  const changeId: Id<"memoryChanges"> = await ctx.db.insert("memoryChanges", {
    documentId,
    revision: fields.revision,
    start,
    removed: before.slice(start),
    added: after.slice(start),
    ...origin,
  })
  await ctx.scheduler.runAfter(retention, internal.memory.expire, { changeId })
  return { revision: fields.revision, changeId }
}

export const expire = internalMutation({
  args: { changeId: v.id("memoryChanges") },
  returns: v.null(),
  handler: async (ctx, { changeId }) => {
    await ctx.db.delete(changeId)
    return null
  },
})

export const save = mutation({
  args: {
    projectId: scope,
    revision: v.number(),
    body: v.string(),
    chatId: v.optional(v.id("chats")),
  },
  returns: result,
  handler: async (ctx, { projectId, revision, body, chatId }) => {
    const user = await requireCurrentUser(ctx)
    if (
      projectId &&
      (await requireOwnedProject(ctx, projectId, user._id)).archived
    )
      return "conflict" as const
    if (chatId) {
      const chat = await ctx.db.get(chatId)
      if (
        chat?.userId !== user._id ||
        (projectId && chat.projectId !== projectId)
      )
        return "conflict" as const
    }
    const doc = await find(ctx, user._id, projectId ?? undefined)
    if (current(doc).revision !== revision) return "conflict" as const
    return write(ctx, user._id, projectId ?? undefined, doc, body, { chatId })
  },
})

export const changeStatus = query({
  args: { changeId: v.id("memoryChanges") },
  returns: v.union(v.null(), v.literal("active"), v.literal("undone")),
  handler: async (ctx, { changeId }) => {
    const user = await requireCurrentUser(ctx)
    const change = await ctx.db.get(changeId)
    if (!change || (await ctx.db.get(change.documentId))?.userId !== user._id)
      return null
    return change.undone ? ("undone" as const) : ("active" as const)
  },
})

export const undo = mutation({
  args: { changeId: v.id("memoryChanges") },
  returns: result,
  handler: async (ctx, { changeId }) => {
    const user = await requireCurrentUser(ctx)
    const edit = await ctx.db.get(changeId)
    if (!edit || edit.undone || edit._creationTime <= Date.now() - retention)
      return "conflict" as const
    const doc = await ctx.db.get(edit.documentId)
    if (
      !doc ||
      doc.userId !== user._id ||
      (doc.projectId &&
        (await requireOwnedProject(ctx, doc.projectId, user._id)).archived)
    )
      return "conflict" as const
    let start = edit.start
    const later = ctx.db
      .query("memoryChanges")
      .withIndex("by_revision", (q) =>
        q.eq("documentId", doc._id).gt("revision", edit.revision)
      )
    let revision = edit.revision
    for await (const next of later) {
      if (next.revision !== ++revision) return "conflict" as const
      if (next.start + next.removed.length <= start)
        start += next.added.length - next.removed.length
      else if (next.start < start + edit.added.length)
        return "conflict" as const
    }
    if (revision !== doc.revision) return "conflict" as const
    const body = lines(doc.body)
    if (edit.added.some((line, i) => body[start + i] !== line))
      return "conflict" as const
    body.splice(start, edit.added.length, ...edit.removed)
    await ctx.db.patch(edit._id, { undone: true })
    return write(ctx, user._id, doc.projectId, doc, body.join("\n"), {
      undoOf: changeId,
    })
  },
})
