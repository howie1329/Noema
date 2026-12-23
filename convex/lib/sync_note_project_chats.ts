import { internal } from "../_generated/api"
import type { Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"
import { findEmbedding } from "./embedding_jobs"
import { cancel } from "./learning"

export async function syncChatsProjectForNote(
  ctx: MutationCtx,
  noteId: Id<"notes">,
  userId: Id<"users">,
  projectId: Id<"projects"> | undefined,
): Promise<void> {
  const vector = await findEmbedding(ctx, noteId)
  if (vector && vector.projectId !== projectId)
    await ctx.db.patch(vector._id, { projectId })
  const chats = ctx.db
    .query("chats")
    .withIndex("by_noteId_and_updatedAt", (q) => q.eq("noteId", noteId))
  for await (const chat of chats) {
    if (chat.userId !== userId || chat.projectId === projectId) continue
    await cancel(ctx, chat._id)
    await ctx.db.patch(chat._id, { projectId, updatedAt: Date.now() })
    await ctx.scheduler.runAfter(0, internal.embeddings.syncScope, {
      chatId: chat._id,
    })
  }
}
