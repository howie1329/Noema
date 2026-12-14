type OpenNoteHandler = (noteId: string, panel?: "history") => void

let openNoteHandler: OpenNoteHandler | null = null
export function registerOpenNote(handler: OpenNoteHandler | null) {
  openNoteHandler = handler
}

export function requestOpenNote(noteId: string) {
  openNoteHandler?.(noteId)
}

export function requestNoteHistory(noteId: string) {
  openNoteHandler?.(noteId, "history")
}
