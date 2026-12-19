import type { Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"
import { parseMentions, type MentionKind } from "./mentions"

type StoredTarget = {
  kind: MentionKind
  targetNoteId?: Id<"notes">
  targetChatId?: Id<"chats">
  targetProjectId?: Id<"projects">
}

function targetKey(target: {
  kind: string
  targetNoteId?: string
  targetChatId?: string
  targetProjectId?: string
}) {
  return `${target.kind}:${target.targetNoteId ?? target.targetChatId ?? target.targetProjectId ?? ""}`
}

async function storedTarget(
  ctx: MutationCtx,
  userId: Id<"users">,
  sourceNoteId: Id<"notes">,
  kind: MentionKind,
  rawId: string,
): Promise<StoredTarget | null> {
  if (kind === "note") {
    const id = ctx.db.normalizeId("notes", rawId)
    if (!id || id === sourceNoteId) return null
    const doc = await ctx.db.get(id)
    if (doc && doc.userId !== userId) return null
    return { kind, targetNoteId: id }
  }
  if (kind === "chat") {
    const id = ctx.db.normalizeId("chats", rawId)
    if (!id) return null
    const doc = await ctx.db.get(id)
    if (doc && doc.userId !== userId) return null
    return { kind, targetChatId: id }
  }
  const id = ctx.db.normalizeId("projects", rawId)
  if (!id) return null
  const doc = await ctx.db.get(id)
  if (doc && doc.userId !== userId) return null
  return { kind, targetProjectId: id }
}

export async function syncNoteLinks(
  ctx: MutationCtx,
  note: { noteId: Id<"notes">; userId: Id<"users">; body: string },
) {
  const wanted: StoredTarget[] = []
  const seen = new Set<string>()
  for (const mention of parseMentions(note.body)) {
    const target = await storedTarget(
      ctx,
      note.userId,
      note.noteId,
      mention.kind,
      mention.id,
    )
    if (!target) continue
    const key = targetKey(target)
    if (seen.has(key)) continue
    seen.add(key)
    wanted.push(target)
  }
  const existing = await ctx.db
    .query("noteLinks")
    .withIndex("by_sourceNoteId", (q) => q.eq("sourceNoteId", note.noteId))
    .collect()
  const nextKeys = wanted.map(targetKey).sort()
  const currentKeys = existing.map(targetKey).sort()
  if (
    nextKeys.length === currentKeys.length &&
    nextKeys.every((key, index) => key === currentKeys[index])
  ) {
    return
  }
  for (const row of existing) await ctx.db.delete(row._id)
  for (const target of wanted) {
    await ctx.db.insert("noteLinks", {
      userId: note.userId,
      sourceNoteId: note.noteId,
      ...target,
    })
  }
}

export async function removeOutgoingLinks(
  ctx: MutationCtx,
  noteId: Id<"notes">,
) {
  const rows = await ctx.db
    .query("noteLinks")
    .withIndex("by_sourceNoteId", (q) => q.eq("sourceNoteId", noteId))
    .collect()
  for (const row of rows) await ctx.db.delete(row._id)
}
