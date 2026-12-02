import type { Doc, Id } from "@convex/_generated/dataModel"

import {
  isDraftChatId,
  type DraftChatSession,
} from "@/lib/draft-chat"

/**
 * Right-rail chat id valid for the current main focus.
 * With a note focused: only chats attached to that note.
 * Without a note: no live thread in the rail (picker/empty only).
 */
export function panelChatIdForNote(
  focusedNoteId: Id<"notes"> | null,
  panelChatId: string | null,
  chatsById: Record<Id<"chats">, Doc<"chats">>,
): string | null {
  if (!panelChatId || !focusedNoteId) {
    return null
  }
  if (isDraftChatId(panelChatId)) {
    return null
  }
  if (!(panelChatId in chatsById)) {
    return null
  }
  const chat = chatsById[panelChatId as Id<"chats">]
  if (chat.noteId !== focusedNoteId) {
    return null
  }
  return panelChatId
}

export function effectivePanelChatId(args: {
  focusedNoteId: Id<"notes"> | null
  panelChatId: string | null
  chatsById: Record<Id<"chats">, Doc<"chats">>
  draftChats: Record<string, DraftChatSession>
}): string | null {
  const { focusedNoteId, panelChatId, chatsById, draftChats } = args
  if (!panelChatId || !focusedNoteId) {
    return null
  }
  if (isDraftChatId(panelChatId)) {
    if (!(panelChatId in draftChats)) {
      return null
    }
    const session = draftChats[panelChatId]
    if (session.noteId !== focusedNoteId) {
      return null
    }
    return panelChatId
  }
  return panelChatIdForNote(focusedNoteId, panelChatId, chatsById)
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
  panelChatId: string | null,
  focusedChatId: Id<"chats"> | null,
): Id<"chats"> | null {
  if (panelChatId) {
    if (isDraftChatId(panelChatId)) {
      return null
    }
    return panelChatId as Id<"chats">
  }
  return focusedChatId
}