import type { Id } from "@convex/_generated/dataModel"

export const DRAFT_NOTE_PREFIX = "draft:" as const

export type DraftNoteSession = {
  draftId: string
  title: string
  body: string
  projectId?: Id<"projects">
  userEditedTitle: boolean
  aiTitleAttempted: boolean
  promotedNoteId?: Id<"notes">
}

export function createDraftNoteId(): string {
  return `${DRAFT_NOTE_PREFIX}${crypto.randomUUID()}`
}

export function isDraftNoteId(itemId: string): boolean {
  return itemId.startsWith(DRAFT_NOTE_PREFIX)
}

export function createDraftSession(
  projectId?: Id<"projects">,
): DraftNoteSession {
  return {
    draftId: createDraftNoteId(),
    title: "",
    body: "",
    projectId,
    userEditedTitle: false,
    aiTitleAttempted: false,
  }
}

export function isDraftContentEmpty(session: Pick<DraftNoteSession, "title" | "body">): boolean {
  return session.title.trim() === "" && session.body.trim() === ""
}

export function draftTabTitle(session: Pick<DraftNoteSession, "title">): string {
  const trimmed = session.title.trim()
  return trimmed || "Untitled"
}

export type DraftTabController = {
  flush: () => Promise<void>
  getSnapshot: () => {
    title: string
    body: string
    userEditedTitle: boolean
    aiTitleAttempted: boolean
    promotedNoteId: Id<"notes"> | null
  }
}