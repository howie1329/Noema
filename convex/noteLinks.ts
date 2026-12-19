import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { query, type QueryCtx } from "./_generated/server"
import { getCurrentUserIfExists } from "./lib/auth"
import type { MentionKind } from "./lib/mentions"

const linkResult = v.object({
  id: v.string(),
  kind: v.union(v.literal("note"), v.literal("chat"), v.literal("folder")),
  title: v.string(),
  folder: v.optional(v.string()),
  available: v.boolean(),
})

function unavailable(kind: MentionKind, id: string) {
  return { id, kind, title: "Unavailable", available: false as const }
}

async function folderName(
  ctx: QueryCtx,
  userId: Id<"users">,
  projectId: Id<"projects"> | undefined,
) {
  if (!projectId) return undefined
  const folder = await ctx.db.get(projectId)
  return folder?.userId === userId ? folder.name : undefined
}

async function present(
  ctx: QueryCtx,
  userId: Id<"users">,
  kind: MentionKind,
  id: string,
) {
  const key =
    kind === "note"
      ? ctx.db.normalizeId("notes", id)
      : kind === "chat"
        ? ctx.db.normalizeId("chats", id)
        : ctx.db.normalizeId("projects", id)
  if (!key) return unavailable(kind, id)
  const doc = await ctx.db.get(key)
  if (!doc || doc.userId !== userId) return unavailable(kind, id)
  if (kind === "folder") {
    const folder = doc as Doc<"projects">
    return { id: folder._id, kind, title: folder.name, available: true as const }
  }
  const item = doc as Doc<"notes"> | Doc<"chats">
  const title =
    item.title.trim() || (kind === "note" ? "Untitled" : "Untitled chat")
  const folder = await folderName(ctx, userId, item.projectId)
  return {
    id: item._id,
    kind,
    title,
    ...(folder ? { folder } : {}),
    available: true as const,
  }
}

async function requireOwnedNote(
  ctx: QueryCtx,
  noteId: Id<"notes">,
  userId: Id<"users">,
) {
  const note = await ctx.db.get(noteId)
  return note?.userId === userId ? note : null
}

export const outgoing = query({
  args: { noteId: v.id("notes") },
  returns: v.array(linkResult),
  handler: async (ctx, { noteId }) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return []
    if (!(await requireOwnedNote(ctx, noteId, user._id))) return []
    const rows = await ctx.db
      .query("noteLinks")
      .withIndex("by_sourceNoteId", (q) => q.eq("sourceNoteId", noteId))
      .take(40)
    const items = []
    for (const row of rows) {
      if (row.userId !== user._id) continue
      if (row.kind === "note" && row.targetNoteId) {
        items.push(await present(ctx, user._id, "note", row.targetNoteId))
      } else if (row.kind === "chat" && row.targetChatId) {
        items.push(await present(ctx, user._id, "chat", row.targetChatId))
      } else if (row.kind === "folder" && row.targetProjectId) {
        items.push(await present(ctx, user._id, "folder", row.targetProjectId))
      }
    }
    return items
  },
})

export const incoming = query({
  args: { noteId: v.id("notes") },
  returns: v.array(linkResult),
  handler: async (ctx, { noteId }) => {
    const user = await getCurrentUserIfExists(ctx)
    if (!user) return []
    if (!(await requireOwnedNote(ctx, noteId, user._id))) return []
    const rows = await ctx.db
      .query("noteLinks")
      .withIndex("by_targetNoteId", (q) => q.eq("targetNoteId", noteId))
      .take(40)
    const items = []
    for (const row of rows) {
      if (row.userId !== user._id) continue
      const source = await ctx.db.get(row.sourceNoteId)
      if (!source || source.userId !== user._id) continue
      items.push(await present(ctx, user._id, "note", source._id))
    }
    return items
  },
})
