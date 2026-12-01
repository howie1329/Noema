import type { Doc, Id } from "@convex/_generated/dataModel"

/**
 * Right-rail chat id valid for the current main focus.
 * With a note focused: only chats attached to that note.
 * Without a note: no live thread in the rail (picker/empty only).
 */
export function panelChatIdForNote(
  focusedNoteId: Id<"notes"> | null,
  panelChatId: Id<"chats"> | null,
  chatsById: Record<Id<"chats">, Doc<"chats">>,
): Id<"chats"> | null {
  if (!panelChatId || !focusedNoteId) {
    return null
  }
  const chat = chatsById[panelChatId]
  if (!chat || chat.noteId !== focusedNoteId) {
    return null
  }
  return panelChatId
}