import type { Doc } from "@convex/_generated/dataModel"

const RECENT_LIMIT = 8

export function recentByUpdatedAt<T extends { updatedAt: number }>(
  items: T[],
  limit = RECENT_LIMIT,
): T[] {
  return [...items].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit)
}

export function recentNotes(
  notes: Doc<"notes">[],
  limit = RECENT_LIMIT,
): Doc<"notes">[] {
  return recentByUpdatedAt(notes, limit)
}

export function recentChats(
  chats: Doc<"chats">[],
  limit = RECENT_LIMIT,
): Doc<"chats">[] {
  return recentByUpdatedAt(chats, limit)
}