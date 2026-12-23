import { cancel, noteEvidence } from "./learning"
import { clearMemberships } from "./workspace"
import { invalidateSearch } from "./search_revision"
import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"
import { removeEmbedding, scheduleEmbedding } from "./embedding_jobs"
import { removeOutgoingLinks, syncNoteLinks } from "./note_links"
import { buildNoteFields, type NoteFieldPatch } from "./note_properties"

type NoteContent = Pick<Doc<"notes">, "title" | "body">

export function hasNoteContentChanged(before: NoteContent, after: NoteContent) {
  return before.title !== after.title || before.body !== after.body
}

export async function insertNote(
  ctx: MutationCtx,
  userId: Id<"users">,
  patch: NoteFieldPatch & { title: string }
) {
  const fields = buildNoteFields(
    { userId, title: patch.title, body: patch.body ?? "" },
    patch
  )
  const id = await ctx.db.insert("notes", fields)
  await syncNoteLinks(ctx, { noteId: id, userId, body: fields.body })
  await scheduleEmbedding(ctx, id, fields)
  await invalidateSearch(ctx, userId)
  return id
}

export async function updateNote(
  ctx: MutationCtx,
  note: Doc<"notes">,
  patch: NoteFieldPatch,
  typed?: string
) {
  const next = buildNoteFields(note, patch)
  const fields = {
    ...next,
    bodyRevision: (note.bodyRevision ?? 0) + (note.body === next.body ? 0 : 1),
  }
  if (note.projectId !== fields.projectId) await cancel(ctx, note._id)
  else if (note.body !== fields.body)
    await noteEvidence(ctx, note, fields.body, typed)
  await ctx.db.replace("notes", note._id, fields)
  const changed = hasNoteContentChanged(note, fields)
  if (changed || note.projectId !== fields.projectId)
    await invalidateSearch(ctx, note.userId)
  if (changed) {
    await removeEmbedding(ctx, note._id)
    await scheduleEmbedding(ctx, note._id, fields)
  }
  if (note.body !== fields.body) {
    await syncNoteLinks(ctx, {
      noteId: note._id,
      userId: note.userId,
      body: fields.body,
    })
  }
  return fields
}

export async function deleteNote(ctx: MutationCtx, note: Doc<"notes">) {
  await removeOutgoingLinks(ctx, note._id)
  await removeEmbedding(ctx, note._id)
  await clearMemberships(ctx, note._id)
  await ctx.db.delete("notes", note._id)
  await invalidateSearch(ctx, note.userId)
}
