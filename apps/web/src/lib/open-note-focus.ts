type OpenNoteHandler = (noteId: string) => void

let openNoteHandler: OpenNoteHandler | null = null
let historyNoteId: string | null = null
const historyListeners = new Set<() => void>()

export function registerOpenNote(handler: OpenNoteHandler | null) {
  openNoteHandler = handler
}

export function requestOpenNote(noteId: string) {
  openNoteHandler?.(noteId)
}

function emitHistory() {
  for (const listener of historyListeners) listener()
}

export function requestNoteHistory(noteId: string) {
  requestOpenNote(noteId)
  historyNoteId = noteId
  emitHistory()
}

export function clearNoteHistory() {
  if (historyNoteId === null) return
  historyNoteId = null
  emitHistory()
}

export function subscribeNoteHistory(listener: () => void) {
  historyListeners.add(listener)
  return () => {
    historyListeners.delete(listener)
  }
}

export function noteHistoryNoteId(): string | null {
  return historyNoteId
}
