import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx } from "../_generated/server"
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
  return await ctx.db.insert("notes", fields)
}

export async function updateNote(
  ctx: MutationCtx,
  note: Doc<"notes">,
  patch: NoteFieldPatch,
) {
  const fields = buildNoteFields(note, patch)
  await ctx.db.replace("notes", note._id, fields)
  return fields
}

export async function deleteNote(ctx: MutationCtx, note: Doc<"notes">) {
  await ctx.db.delete("notes", note._id)
}
