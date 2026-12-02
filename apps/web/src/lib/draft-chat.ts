import type { Id } from "@convex/_generated/dataModel"

export const DRAFT_CHAT_PREFIX = "draft-chat:" as const

export const DEFAULT_NEW_CHAT_TITLE = "New chat"

export type DraftChatSession = {
  draftId: string
  noteId?: Id<"notes">
  projectId?: Id<"projects">
  promotedChatId?: Id<"chats">
}

export function createDraftChatId(): string {
  return `${DRAFT_CHAT_PREFIX}${crypto.randomUUID()}`
}

export function isDraftChatId(itemId: string): boolean {
  return itemId.startsWith(DRAFT_CHAT_PREFIX)
}

export function createDraftChatSession(options?: {
  noteId?: Id<"notes">
  projectId?: Id<"projects">
}): DraftChatSession {
  return {
    draftId: createDraftChatId(),
    noteId: options?.noteId,
    projectId: options?.projectId,
  }
}

export function isDraftChatEmpty(
  session: Pick<DraftChatSession, "promotedChatId">,
): boolean {
  return session.promotedChatId === undefined
}

export function draftChatTabTitle(
  _session?: Pick<DraftChatSession, "promotedChatId">,
): string {
  return DEFAULT_NEW_CHAT_TITLE
}