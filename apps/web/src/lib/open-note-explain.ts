type NoteExplainHandler = (noteId: string, text: string) => void

let handler: NoteExplainHandler | null = null

export function registerNoteExplain(next: NoteExplainHandler | null) {
  handler = next
}

export function requestNoteExplain(noteId: string, text: string) {
  handler?.(noteId, text)
}
