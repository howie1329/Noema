import { preferences } from "./lib/workspace"
import { v, type Infer } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import {
  action,
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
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
  messageId: v.optional(v.id("messages")),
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

type Ranked = {
  hit: Hit
  tier: number
  rank: number
  updated: number
  projectId?: Id<"projects">
  scopeId?: Id<"projects">
}

async function keywordCandidates(
  ctx: QueryCtx,
  owner: Id<"users">,
  term: string
): Promise<Ranked[]> {
  const hits = new Map<string, Ranked>()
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
    const tier = body ? 3 : title === term ? 0 : title.startsWith(term) ? 1 : 2
    if (body) hit.excerpt = excerpt(body, term)
    hits.set(item._id, {
      hit,
      tier,
      rank,
      updated: item.updatedAt,
      projectId: "projectId" in item ? item.projectId : undefined,
      scopeId: "name" in item ? item._id : item.projectId,
    })
  }
  const [notes, chats, folders, bodies, messages] = await Promise.all([
    ctx.db
      .query("notes")
      .withSearchIndex("search_title", (q) =>
        q.search("title", term).eq("userId", owner)
      )
      .take(20),
    ctx.db
      .query("chats")
      .withSearchIndex("search_title", (q) =>
        q.search("title", term).eq("userId", owner)
      )
      .take(20),
    ctx.db
      .query("projects")
      .withSearchIndex("search_name", (q) =>
        q.search("name", term).eq("userId", owner)
      )
      .take(20),
    ctx.db
      .query("notes")
      .withSearchIndex("search_body", (q) =>
        q.search("body", term).eq("userId", owner)
      )
      .take(20),
    ctx.db
      .query("messages")
      .withSearchIndex("search_text", (q) =>
        q.search("searchText", term).eq("userId", owner)
      )
      .take(40),
  ])
  for (const items of [notes, chats, folders])
    items.forEach((item, index) => add(item, index))
  bodies.forEach((note, index) => add(note, index, note.body))
  const seen = new Set<string>()
  for (const [index, message] of messages.entries()) {
    if (seen.has(message.chatId) || !message.searchText) continue
    seen.add(message.chatId)
    const chat = await ctx.db.get("chats", message.chatId)
    if (chat) {
      add(chat, index, message.searchText)
      const match = hits.get(chat._id)
      if (match) match.hit.messageId = message._id
    }
  }
  return Array.from(hits.values()).sort(
    (a, b) => a.tier - b.tier || a.rank - b.rank || b.updated - a.updated
  )
}

async function withFolders(
  ctx: QueryCtx,
  owner: Id<"users">,
  ranked: Ranked[]
) {
  return Promise.all(
    ranked.map(async ({ hit, projectId }) => {
      if (projectId) {
        const folder = await ctx.db.get("projects", projectId)
        if (folder?.userId === owner) hit.folder = folder.name
      }
      return hit
    })
  )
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
    const hits = new Map<string, Ranked>()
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
      for (const candidate of await keywordCandidates(ctx, owner, term)) {
        hits.set(candidate.hit.id, candidate)
      }
    }
    const top = Array.from(hits.values())
      .sort(
        (a, b) => a.tier - b.tier || a.rank - b.rank || b.updated - a.updated
      )
      .slice(0, 20)
    return withFolders(ctx, owner, top)
  },
})

const MENTION_LIMIT = 8

export const mentions = query({
  args: {
    workspaceId: v.optional(v.id("workspaces")),
    text: v.string(),
    projectId: v.optional(v.id("projects")),
    excludeNoteId: v.optional(v.id("notes")),
  },
  returns: v.array(result),
  handler: async (ctx, { text, projectId, excludeNoteId, workspaceId }) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return []
    const owner = user._id
    const term = text.trim().toLowerCase()
    const folder =
      projectId && (await ctx.db.get(projectId))?.userId === owner
        ? projectId
        : undefined
    if (!term) {
      const ranked: Ranked[] = []
      const seen = new Set<string>()
      function push(item: Item) {
        if (ranked.length >= MENTION_LIMIT || item.userId !== owner) return
        if (item._id === excludeNoteId || seen.has(item._id)) return
        seen.add(item._id)
        const hit = describe(item)
        ranked.push({
          hit,
          tier: 0,
          rank: ranked.length,
          updated: item.updatedAt,
          projectId: "projectId" in item ? item.projectId : undefined,
        })
      }
      if (folder) {
        const [notes, chats] = await Promise.all([
          ctx.db
            .query("notes")
            .withIndex("by_projectId_and_updatedAt", (q) =>
              q.eq("projectId", folder)
            )
            .order("desc")
            .take(MENTION_LIMIT),
          ctx.db
            .query("chats")
            .withIndex("by_projectId_and_updatedAt", (q) =>
              q.eq("projectId", folder)
            )
            .order("desc")
            .take(MENTION_LIMIT),
        ])
        const nearby = [...notes, ...chats].sort(
          (a, b) => b.updatedAt - a.updatedAt
        )
        for (const item of nearby) push(item)
      }
      const prefs = await preferences(ctx, owner, workspaceId)
      for (const id of prefs?.recent ?? []) {
        if (ranked.length >= MENTION_LIMIT) break
        const key =
          ctx.db.normalizeId("notes", id) ?? ctx.db.normalizeId("chats", id)
        if (!key) continue
        const item = await ctx.db.get(key)
        if (item) push(item)
      }
      return withFolders(ctx, owner, ranked)
    }
    const ranked = (await keywordCandidates(ctx, owner, term))
      .filter((item) => item.hit.id !== excludeNoteId)
      .sort((a, b) => {
        const aHere = folder && a.scopeId === folder ? 0 : 1
        const bHere = folder && b.scopeId === folder ? 0 : 1
        return (
          aHere - bHere ||
          a.tier - b.tier ||
          a.rank - b.rank ||
          b.updated - a.updated
        )
      })
      .slice(0, MENTION_LIMIT)
    return withFolders(ctx, owner, ranked)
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
  args: {
    ids: v.array(v.union(v.id("noteEmbeddings"), v.id("chatEmbeddings"))),
    term: v.optional(v.string()),
  },
  returns: v.array(result),
  handler: async (ctx, { ids, term = "" }) => {
    const user = await getCurrentUserIfExists(ctx)
    const hits: Hit[] = []
    if (!user) return hits
    const seen = new Set<string>()
    for (const key of ids.slice(0, 80)) {
      if (hits.length === 20) break
      // Leave room for an embedding, a full note and its folder.
      if (
        (await ctx.meta.getTransactionMetrics()).bytesRead.remaining <
        3 * 1024 * 1024
      )
        break
      const id = ctx.db.normalizeId("noteEmbeddings", key)
      if (!id) {
        const chatKey = ctx.db.normalizeId("chatEmbeddings", key)
        const row = chatKey ? await ctx.db.get(chatKey) : null
        if (
          row?.userId !== user._id ||
          row.status !== "ready" ||
          !row.embedding ||
          row.model !== MODEL ||
          row.version !== VERSION ||
          seen.has(row.chatId)
        )
          continue
        const chat = await ctx.db.get(row.chatId)
        if (chat?.userId !== user._id) continue
        const answer = await ctx.db.get(row.answerId)
        if (
          !answer?.searchText ||
          answer.chatId !== chat._id ||
          answer.userId !== user._id ||
          !answer.questionId
        )
          continue
        const question = await ctx.db.get(answer.questionId)
        if (
          !question?.searchText ||
          question.chatId !== chat._id ||
          question.userId !== user._id
        )
          continue
        const words = term.toLowerCase().split(/\s+/).filter(Boolean)
        const overlap = (text: string) =>
          words.filter((word) => text.includes(word)).length
        const match =
          overlap(question.searchText.toLowerCase()) >
          overlap(answer.searchText.toLowerCase())
            ? question
            : answer
        const hit = describe(chat)
        hit.messageId = match._id
        hit.excerpt = excerpt(match.searchText!, term.toLowerCase())
        if (chat.projectId) {
          const folder = await ctx.db.get(chat.projectId)
          if (folder?.userId === user._id) hit.folder = folder.name
        }
        seen.add(chat._id)
        hits.push(hit)
        continue
      }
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

export const loadEmbedding = internalQuery({
  args: { noteId: v.id("notes") },
  returns: v.union(
    v.null(),
    v.object({
      userId: v.id("users"),
      embeddingId: v.id("noteEmbeddings"),
      embedding: v.array(v.float64()),
    })
  ),
  handler: async (ctx, { noteId }) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return null
    const note = await ctx.db.get(noteId)
    if (note?.userId !== user._id) return null
    const row = await ctx.db
      .query("noteEmbeddings")
      .withIndex("by_noteId", (q) => q.eq("noteId", noteId))
      .unique()
    if (
      row?.userId !== user._id ||
      row.status !== "ready" ||
      row.model !== MODEL ||
      row.version !== VERSION ||
      !row.embedding
    )
      return null
    return {
      userId: user._id,
      embeddingId: row._id,
      embedding: row.embedding,
    }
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
      const [notes, chats] = await Promise.all([
        ctx.vectorSearch("noteEmbeddings", "by_embedding", {
          vector,
          limit: 20,
          filter: (q) => q.eq("userId", owner),
        }),
        ctx
          .vectorSearch("chatEmbeddings", "by_embedding", {
            vector,
            limit: 60,
            filter: (q) => q.eq("userId", owner),
          })
          .catch(() => []),
      ])
      const matches = [...notes, ...chats].sort((a, b) => b._score - a._score)
      stats.vectorMs = Date.now() - vectorStart
      stats.candidates = matches.length
      const ids = matches
        .filter((m) => m._score >= MIN_SIMILARITY)
        .map((m) => m._id)
      const hits: Hit[] = ids.length
        ? await ctx.runQuery(internal.search.hydrate, { ids, term })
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

export const related = action({
  args: { noteId: v.id("notes") },
  returns: v.array(result),
  handler: async (ctx, { noteId }): Promise<Hit[]> => {
    if (!(await ctx.auth.getUserIdentity())) return []
    const loaded: {
      userId: Id<"users">
      embeddingId: Id<"noteEmbeddings">
      embedding: number[]
    } | null = await ctx.runQuery(internal.search.loadEmbedding, { noteId })
    if (!loaded) return []
    const matches = await ctx.vectorSearch("noteEmbeddings", "by_embedding", {
      vector: loaded.embedding,
      limit: 8,
      filter: (q) => q.eq("userId", loaded.userId),
    })
    const ids = matches
      .filter(
        (match) =>
          match._id !== loaded.embeddingId && match._score >= MIN_SIMILARITY
      )
      .map((match) => match._id)
      .slice(0, 5)
    if (!ids.length) return []
    const hits: Hit[] = await ctx.runQuery(internal.search.hydrate, { ids })
    return hits.filter((hit) => hit.id !== noteId)
  },
})

// Resolve the current title separately from content. Folder membership and
// ownership are checked in the same transaction as each requested page.
export const source = query({
  args: {
    kind: v.union(v.literal("note"), v.literal("chat"), v.literal("folder")),
    id: v.string(),
    parent: v.optional(v.string()),
    read: v.optional(v.boolean()),
    phrase: v.optional(v.string()),
    cursor: v.optional(v.string()),
    collection: v.optional(v.union(v.literal("notes"), v.literal("chats"))),
  },
  returns: v.union(
    v.null(),
    v.object({
      title: v.string(),
      body: v.optional(v.string()),
      revision: v.optional(v.number()),
      next: v.optional(v.string()),
      items: v.optional(v.array(result)),
      messages: v.optional(
        v.array(v.object({ role: v.string(), text: v.string() }))
      ),
    })
  ),
  handler: async (ctx, args) => {
    const owner = (await getCurrentUserIfExists(ctx))?._id
    if (!owner) return null
    const parent = args.parent
      ? ctx.db.normalizeId("projects", args.parent)
      : null
    if (
      args.parent &&
      (!parent || (await ctx.db.get(parent))?.userId !== owner)
    )
      return null
    const options = {
      cursor: args.cursor ?? null,
      numItems: 20,
      maximumBytesRead: 3000000,
    }
    if (args.kind === "folder") {
      const id = ctx.db.normalizeId("projects", args.id)
      const folder = id ? await ctx.db.get(id) : null
      if (!folder || folder.userId !== owner || parent) return null
      if (!args.read) return { title: folder.name }
      const page =
        args.collection === "chats"
          ? await ctx.db
              .query("chats")
              .withIndex("by_projectId_and_updatedAt", (q) =>
                q.eq("projectId", folder._id)
              )
              .order("desc")
              .paginate(options)
          : await ctx.db
              .query("notes")
              .withIndex("by_projectId_and_updatedAt", (q) =>
                q.eq("projectId", folder._id)
              )
              .order("desc")
              .paginate(options)
      return {
        title: folder.name,
        items: page.page.filter((item) => item.userId === owner).map(describe),
        next: page.isDone ? undefined : page.continueCursor,
      }
    }
    if (args.kind === "note") {
      const id = ctx.db.normalizeId("notes", args.id)
      const note = id ? await ctx.db.get(id) : null
      if (
        !note ||
        note.userId !== owner ||
        (parent && note.projectId !== parent)
      )
        return null
      return {
        title: describe(note).title,
        body: args.read ? note.body : undefined,
        revision: note.bodyRevision,
      }
    }
    const id = ctx.db.normalizeId("chats", args.id)
    const chat = id ? await ctx.db.get(id) : null
    if (!chat || chat.userId !== owner || (parent && chat.projectId !== parent))
      return null
    const title = describe(chat).title
    if (!args.read) return { title }
    const phrase = args.phrase?.trim()
    const page = phrase
      ? await ctx.db
          .query("messages")
          .withSearchIndex("within_chat", (q) =>
            q
              .search("searchText", phrase)
              .eq("userId", owner)
              .eq("chatId", chat._id)
          )
          .paginate(options)
      : await ctx.db
          .query("messages")
          .withIndex("by_chatId", (q) => q.eq("chatId", chat._id))
          .order("desc")
          .paginate({ ...options, numItems: 100 })
    return {
      title,
      next: page.isDone ? undefined : page.continueCursor,
      messages: page.page
        .flatMap((m) =>
          m.userId === owner &&
          m.status === "done" &&
          m.role !== "system" &&
          m.searchText
            ? [{ role: m.role, text: m.searchText }]
            : []
        )
        .reverse(),
    }
  },
})
