import { cancel } from "./learning"
import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"

export async function syncChatsProjectForNote(
  ctx: MutationCtx,
  noteId: Id<"notes">,
  userId: Id<"users">,
  projectId: Id<"projects"> | undefined,
): Promise<void> {
  for (;;) {
    const batch = await ctx.db
      .query("chats")
      .withIndex("by_noteId_and_updatedAt", (q) => q.eq("noteId", noteId))
      .take(50)
    if (batch.length === 0) {
      return
    }
    for (const chat of batch) {
      if (chat.userId !== userId) continue
      if (chat.projectId !== projectId) await cancel(ctx, chat._id)
      const now = Date.now()
      if (projectId !== undefined) {
        await ctx.db.patch(chat._id, { projectId, updatedAt: now })
      } else {
        const next: Doc<"chats"> = { ...chat, updatedAt: now }
        delete (next as { projectId?: Id<"projects"> }).projectId
        await ctx.db.replace(chat._id, next)
      }
    }
    if (batch.length < 50) {
      return
    }
  }
}
