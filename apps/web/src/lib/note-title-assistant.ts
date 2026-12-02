import type { Id } from "@convex/_generated/dataModel"

import { fetchNoteTitle } from "@/lib/agent-note-title"
import {
  heuristicNoteTitle,
  shouldRequestAiTitle,
} from "@/lib/note-title"

export async function resolveNoteTitleForClose(args: {
  title: string
  body: string
  userEditedTitle: boolean
  aiTitleAttempted: boolean
  noteId: Id<"notes"> | null
  getToken: () => Promise<string | null>
  markAiAttempted: () => void
}): Promise<string | null> {
  if (args.userEditedTitle || args.title.trim()) {
    return null
  }

  const body = args.body.trim()
  if (!body) {
    return null
  }

  if (!args.aiTitleAttempted) {
    args.markAiAttempted()
    const token = await args.getToken()
    if (token) {
      const aiTitle = await fetchNoteTitle({
        body,
        noteId: args.noteId ?? undefined,
        token,
      })
      if (aiTitle) {
        return aiTitle
      }
    }
  }

  return heuristicNoteTitle(body)
}

export async function maybeSuggestAiTitle(args: {
  title: string
  body: string
  userEditedTitle: boolean
  aiTitleAttempted: boolean
  noteId: Id<"notes"> | null
  getToken: () => Promise<string | null>
  markAiAttempted: () => void
  applyTitle: (title: string) => Promise<void> | void
}): Promise<void> {
  if (!shouldRequestAiTitle(args)) {
    return
  }
  args.markAiAttempted()
  const token = await args.getToken()
  if (!token) return

  const aiTitle = await fetchNoteTitle({
    body: args.body,
    noteId: args.noteId ?? undefined,
    token,
  })
  if (!aiTitle) return
  if (args.userEditedTitle || args.title.trim()) return
  await args.applyTitle(aiTitle)
}