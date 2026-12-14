import { invalidateSearch } from "./search_revision"
import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"
import { removeEmbedding, scheduleEmbedding } from "./embedding_jobs"
import { buildNoteFields, type NoteFieldPatch } from "./note_properties"

type NoteContent = Pick<Doc<"notes">, "title" | "body">

export function hasNoteContentChanged(before: NoteContent, after: NoteContent) {
  return before.title !== after.title || before.body !== after.body
}

export async function insertNote(
  ctx: MutationCtx,
  userId: Id<"users">,
  patch: NoteFieldPatch & { title: string },
) {
  const fields = buildNoteFields(
    { userId, title: patch.title, body: patch.body ?? "" },
    patch,
  )
  const id = await ctx.db.insert("notes", fields)
  await scheduleEmbedding(ctx, id, fields)
  await invalidateSearch(ctx, userId)
  return id
}

export async function updateNote(
  ctx: MutationCtx,
  note: Doc<"notes">,
  patch: NoteFieldPatch,
) {
  const fields = buildNoteFields(note, patch)
  await ctx.db.replace("notes", note._id, fields)
  const changed = hasNoteContentChanged(note, fields)
  if (changed || note.projectId !== fields.projectId)
    await invalidateSearch(ctx, note.userId)
  if (changed) {
    await removeEmbedding(ctx, note._id)
    await scheduleEmbedding(ctx, note._id, fields)
  }
  return fields
}

export async function deleteNote(ctx: MutationCtx, note: Doc<"notes">) {
  await removeEmbedding(ctx, note._id)
  await ctx.db.delete("notes", note._id)
  await invalidateSearch(ctx, note.userId)
}
