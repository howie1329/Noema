import { v, type Infer } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import {
  action,
  internalMutation,
  internalQuery,
  query,
} from "./_generated/server"
import { internal } from "./_generated/api"
import { MODEL, VERSION } from "./lib/embedding_config"
import { revisionFor } from "./lib/search_revision"
import { getCurrentUserIfExists } from "./lib/auth"

const result = v.object({
  id: v.union(v.id("notes"), v.id("chats"), v.id("projects")),
  kind: v.union(v.literal("note"), v.literal("chat"), v.literal("folder")),
  title: v.string(),
  folder: v.optional(v.string()),
  excerpt: v.optional(v.string()),
})
type Hit = Infer<typeof result>
type Item = Doc<"notes"> | Doc<"chats"> | Doc<"projects">

function describe(item: Item): Hit {
  if ("name" in item) return { id: item._id, kind: "folder", title: item.name }
  const kind = "body" in item ? "note" : "chat"
  return {
    id: item._id,
    kind,
    title:
      item.title.trim() || (kind === "note" ? "Untitled" : "Untitled chat"),
  }
}

function excerpt(text: string, term: string) {
  const at = text.toLowerCase().indexOf(term.split(/\s+/)[0])
  const start = Math.max(0, at - 36)
  return (
    (start ? "…" : "") +
    text
      .slice(start, start + 150)
      .replace(/\s+/g, " ")
      .trim() +
    (text.length > start + 150 ? "…" : "")
  )
}

export const workspace = query({
  args: { text: v.string(), recent: v.optional(v.array(v.string())) },
  returns: v.array(result),
  handler: async (ctx, { text, recent }) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return []
    const owner = user._id
    const term = text.trim().toLowerCase()
    const hits = new Map<
      string,
      {
        hit: Hit
        tier: number
        rank: number
        updated: number
        projectId?: Id<"projects">
      }
    >()
    function add(item: Item, rank: number, body?: string) {
      if (item.userId !== owner) return
      const existing = hits.get(item._id)
      if (existing) {
        if (body && !existing.hit.excerpt)
          existing.hit.excerpt = excerpt(body, term)
        return
      }
      const hit = describe(item)
      const title = hit.title.toLowerCase()
      const tier = !term
        ? 0
        : body
          ? 3
          : title === term
            ? 0
            : title.startsWith(term)
              ? 1
              : 2
      if (body) hit.excerpt = excerpt(body, term)
      hits.set(item._id, {
        hit,
        tier,
        rank,
        updated: item.updatedAt,
        projectId: "projectId" in item ? item.projectId : undefined,
      })
    }
    if (!term) {
      for (const id of recent?.slice(0, 5) ?? []) {
        const key =
          ctx.db.normalizeId("notes", id) ??
          ctx.db.normalizeId("chats", id) ??
          ctx.db.normalizeId("projects", id)
        if (!key) continue
        const item = await ctx.db.get(key)
        if (item) add(item, hits.size)
      }
    } else {
      const [notes, chats, folders, bodies, messages] = await Promise.all([
        ctx.db
          .query("notes")
          .withSearchIndex("search_title", (q) =>
            q.search("title", term).eq("userId", owner),
          )
          .take(20),
        ctx.db
          .query("chats")
          .withSearchIndex("search_title", (q) =>
            q.search("title", term).eq("userId", owner),
          )
          .take(20),
        ctx.db
          .query("projects")
          .withSearchIndex("search_name", (q) =>
            q.search("name", term).eq("userId", owner),
          )
          .take(20),
        ctx.db
          .query("notes")
          .withSearchIndex("search_body", (q) =>
            q.search("body", term).eq("userId", owner),
          )
          .take(20),
        ctx.db
          .query("messages")
          .withSearchIndex("search_text", (q) =>
            q.search("searchText", term).eq("userId", owner),
          )
          .take(40),
      ])
      for (const items of [notes, chats, folders])
        items.forEach((item, i) => add(item, i))
      bodies.forEach((note, i) => add(note, i, note.body))
      const seen = new Set<string>()
      for (const [i, message] of messages.entries()) {
        if (seen.has(message.chatId) || !message.searchText) continue
        seen.add(message.chatId)
        const chat = await ctx.db.get("chats", message.chatId)
        if (chat) add(chat, i, message.searchText)
      }
    }
    const top = Array.from(hits.values())
      .sort(
        (a, b) => a.tier - b.tier || a.rank - b.rank || b.updated - a.updated,
      )
      .slice(0, 20)
    return Promise.all(
      top.map(async ({ hit, projectId }) => {
        if (projectId) {
          const folder = await ctx.db.get("projects", projectId)
          if (folder?.userId === owner) hit.folder = folder.name
        }
        return hit
      }),
    )
  },
})

// Calibrated against scripts/evaluate-search.mjs.
const MIN_SIMILARITY = 0.35

export const revision = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const user = await getCurrentUserIfExists(ctx)
    return user ? ((await revisionFor(ctx, user._id))?.revision ?? 0) : 0
  },
})

export const reserve = internalMutation({
  args: {},
  returns: v.union(v.id("users"), v.null()),
  handler: async (ctx) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return null
    const userId = user._id
    const bucket = await ctx.db
      .query("searchBuckets")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .unique()
    const now = Date.now()
    // One token every two seconds, up to a burst of ten.
    const tokens = bucket
      ? Math.min(10, bucket.tokens + (now - bucket.updatedAt) / 2000)
      : 10
    if (tokens < 1) return null
    const next = { tokens: tokens - 1, updatedAt: now }
    if (bucket) await ctx.db.patch(bucket._id, next)
    else await ctx.db.insert("searchBuckets", { userId, ...next })
    return userId
  },
})

export const hydrate = internalQuery({
  args: { ids: v.array(v.id("noteEmbeddings")) },
  returns: v.array(result),
  handler: async (ctx, { ids }) => {
    const user = await getCurrentUserIfExists(ctx)
    const hits: Hit[] = []
    if (!user) return hits
    for (const id of ids.slice(0, 20)) {
      // Leave room for an embedding, a full note and its folder.
      if (
        (await ctx.meta.getTransactionMetrics()).bytesRead.remaining <
        3 * 1024 * 1024
      )
        break
      const row = await ctx.db.get("noteEmbeddings", id)
      if (
        row?.userId !== user._id ||
        row.status !== "ready" ||
        row.model !== MODEL ||
        row.version !== VERSION ||
        !row.embedding
      )
        continue
      const note = await ctx.db.get("notes", row.noteId)
      if (note?.userId !== user._id) continue
      const hit = describe(note)
      const body = note.body.trim().replace(/\s+/g, " ")
      if (body)
        hit.excerpt = body.slice(0, 150) + (body.length > 150 ? "…" : "")
      if (note.projectId) {
        const folder = await ctx.db.get("projects", note.projectId)
        if (folder?.userId === user._id) hit.folder = folder.name
      }
      hits.push(hit)
    }
    return hits
  },
})

export const semantic = action({
  args: { text: v.string() },
  returns: v.union(v.array(result), v.null()),
  handler: async (ctx, { text }): Promise<Hit[] | null> => {
    if (!(await ctx.auth.getUserIdentity()) || text.length > 160) return null
    const term = text.trim().replace(/\s+/g, " ")
    if (term.length < 3) return []
    const start = Date.now()
    const stats = {
      embeddingMs: 0,
      vectorMs: 0,
      candidates: 0,
      accepted: 0,
      outcome: "unavailable",
    }
    try {
      const owner = await ctx.runMutation(internal.search.reserve, {})
      if (!owner) {
        stats.outcome = "limited_or_missing_user"
        return null
      }
      stats.outcome = "embedding_failed"
      const embeddingStart = Date.now()
      const vector = await ctx.runAction(internal.embedQuery.generate, {
        text: term,
      })
      stats.embeddingMs = Date.now() - embeddingStart
      if (!vector) return null
      stats.outcome = "retrieval_failed"
      const vectorStart = Date.now()
      const matches = await ctx.vectorSearch("noteEmbeddings", "by_embedding", {
        vector,
        limit: 20,
        filter: (q) => q.eq("userId", owner),
      })
      stats.vectorMs = Date.now() - vectorStart
      stats.candidates = matches.length
      const ids = matches
        .filter((m) => m._score >= MIN_SIMILARITY)
        .map((m) => m._id)
      const hits: Hit[] = ids.length
        ? await ctx.runQuery(internal.search.hydrate, { ids })
        : []
      stats.accepted = hits.length
      stats.outcome = "success"
      return hits
    } catch {
      return null
    } finally {
      console.info({
        event: "semantic_search",
        ...stats,
        totalMs: Date.now() - start,
      })
    }
  },
})
