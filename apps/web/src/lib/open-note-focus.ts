import type { Id } from "@convex/_generated/dataModel"

type OpenNoteHandler = (
  noteId: string,
  panel?: "history",
  version?: Id<"noteVersions">,
) => void

let openNoteHandler: OpenNoteHandler | null = null
export function registerOpenNote(handler: OpenNoteHandler | null) {
  openNoteHandler = handler
}

export function requestOpenNote(noteId: string) {
  openNoteHandler?.(noteId)
}

export function requestNoteHistory(
  noteId: string,
  version?: Id<"noteVersions">,
) {
  openNoteHandler?.(noteId, "history", version)
}
