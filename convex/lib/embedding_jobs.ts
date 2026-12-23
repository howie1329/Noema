import { internal } from "../_generated/api"
import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"
import { MODEL, VERSION, QUIET_MS, embeddingInput } from "./embedding_config"

export function findEmbedding(ctx: MutationCtx, noteId: Id<"notes">) {
  return ctx.db
    .query("noteEmbeddings")
    .withIndex("by_noteId", (q) => q.eq("noteId", noteId))
    .unique()
}

export async function removeEmbedding(
  ctx: MutationCtx,
  noteId: Id<"notes">,
  row?: Doc<"noteEmbeddings">,
) {
  const current = row ?? (await findEmbedding(ctx, noteId))
  if (!current) return
  if (current.scheduledJobId) {
    const job = await ctx.db.system.get(
      "_scheduled_functions",
      current.scheduledJobId,
    )
    if (job?.state.kind === "pending")
      await ctx.scheduler.cancel(current.scheduledJobId)
  }
  await ctx.db.delete("noteEmbeddings", current._id)
}

export async function scheduleEmbedding(
  ctx: MutationCtx,
  noteId: Id<"notes">,
  note: Pick<Doc<"notes">, "title" | "body" | "userId" | "projectId">,
  delay = QUIET_MS,
) {
  if (!embeddingInput(note)) return
  const id = await ctx.db.insert("noteEmbeddings", {
    noteId,
    userId: note.userId,
    projectId: note.projectId,
    model: MODEL,
    version: VERSION,
    attempts: 0,
    status: "pending",
    updatedAt: Date.now(),
  })
  const scheduledJobId = await ctx.scheduler.runAfter(
    delay,
    internal.generateEmbedding.generate,
    { id },
  )
  await ctx.db.patch("noteEmbeddings", id, { scheduledJobId })
}
