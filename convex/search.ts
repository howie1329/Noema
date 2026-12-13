import { v, type Infer } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { query } from "./_generated/server"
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
