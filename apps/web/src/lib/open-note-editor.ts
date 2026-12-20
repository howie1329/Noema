import type { AiEditSpan } from "@/lib/ai-edit-splice"

export type OpenNoteEditor = {
  flush: () => Promise<void>
  applyAiEdit: (edit: {
    editId: string
    edits: AiEditSpan[]
  }) => Promise<{ status: string }>
  showChanges: (edits: AiEditSpan[]) => void
}

const openNoteEditors = new Map<string, OpenNoteEditor>()
const pendingShows = new Map<string, AiEditSpan[]>()
const claimedEdits = new Set<string>()

export function registerOpenNoteEditor(
  noteId: string,
  editor: OpenNoteEditor | null,
): void {
  if (editor) {
    openNoteEditors.set(noteId, editor)
    return
  }
  openNoteEditors.delete(noteId)
}

export function getOpenNoteEditor(noteId: string): OpenNoteEditor | null {
  return openNoteEditors.get(noteId) ?? null
}

// A note can unmount while the final debounced save is still queued.
const closingSaves = new Map<string, Promise<void>>()
export function trackClosingSave(noteId: string, save: Promise<void>) {
  closingSaves.set(noteId, save)
  function cleanup() {
    if (closingSaves.get(noteId) === save) closingSaves.delete(noteId)
  }
  void save.then(cleanup, cleanup)
}

export async function flushOpenNoteEditor(noteId: string): Promise<void> {
  await closingSaves.get(noteId)
  const editor = openNoteEditors.get(noteId)
  if (!editor) return
  await editor.flush()
}

export function claimAiEdit(editId: string): boolean {
  if (claimedEdits.has(editId)) return false
  claimedEdits.add(editId)
  return true
}

export function queueAiEditHighlight(noteId: string, edits: AiEditSpan[]) {
  pendingShows.set(noteId, edits)
}

export function takeAiEditHighlight(noteId: string): AiEditSpan[] | null {
  const edits = pendingShows.get(noteId) ?? null
  if (edits) pendingShows.delete(noteId)
  return edits
}
