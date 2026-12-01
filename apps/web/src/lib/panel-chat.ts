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
  if (!(panelChatId in chatsById)) {
    return null
  }
  const chat = chatsById[panelChatId]
  if (chat.noteId !== focusedNoteId) {
    return null
  }
  return panelChatId
}

/** Note to stage in main when opening a chat into the rail, if still present. */
export function stagingNoteIdForChat(
  chat: Doc<"chats"> | undefined,
  noteTitleById: Record<string, string>,
): Id<"notes"> | null {
  if (!chat?.noteId) return null
  if (!(chat.noteId in noteTitleById)) return null
  return chat.noteId
}

/** Chats-mode highlight: rail thread wins over main-focused chat. */
export function sidebarActiveChatId(
  panelChatId: Id<"chats"> | null,
  focusedChatId: Id<"chats"> | null,
): Id<"chats"> | null {
  return panelChatId ?? focusedChatId
}