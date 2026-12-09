import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"

export const NOTE_VERSION_SOURCE = "ai-edit" as const

export type NoteVersionSource = typeof NOTE_VERSION_SOURCE

/**
 * Stores a body and title snapshot for version history.
 * `force` always inserts. Without it, an unchanged note reuses the latest snapshot.
 * AI edits pass `force` so the pre-edit body is kept even when it matches the last snapshot.
 */
export async function writeSnapshot(
  ctx: MutationCtx,
  note: Doc<"notes">,
  source: NoteVersionSource,
  options?: { force?: boolean },
): Promise<Id<"noteVersions">> {
  if (!options?.force) {
    const latest = await ctx.db
      .query("noteVersions")
      .withIndex("by_note", (q) => q.eq("noteId", note._id))
      .order("desc")
      .first()
    if (
      latest &&
      latest.body === note.body &&
      latest.title === note.title &&
      latest.source === source
    ) {
      return latest._id
    }
  }

  return await ctx.db.insert("noteVersions", {
    noteId: note._id,
    userId: note.userId,
    title: note.title,
    body: note.body,
    source,
    createdAt: Date.now(),
  })
}
