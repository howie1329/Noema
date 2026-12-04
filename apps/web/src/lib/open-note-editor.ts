type OpenNoteEditor = {
  flush: () => Promise<void>
}

const openNoteEditors = new Map<string, OpenNoteEditor>()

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

export async function flushOpenNoteEditor(noteId: string): Promise<void> {
  const editor = openNoteEditors.get(noteId)
  if (!editor) return
  await editor.flush()
}
