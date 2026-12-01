import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useQuery } from "convex/react"
import { useMemo } from "react"

const NOTES_PAGE = { numItems: 100, cursor: null } as const

export type WorkspaceNotesValue = ReturnType<typeof useWorkspaceNotes>

export function useWorkspaceNotes() {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()

  const listResult = useQuery(
    api.notes.list,
    isAuthenticated ? { paginationOpts: NOTES_PAGE } : "skip",
  )

  const notes = listResult?.page ?? []
  const isLoading =
    authLoading || (isAuthenticated && listResult === undefined)

  const notesById = useMemo(() => {
    const map: Record<Id<"notes">, Doc<"notes">> = {}
    for (const note of notes) {
      map[note._id] = note
    }
    return map
  }, [notes])

  const noteTitleById = useMemo(() => {
    const map: Record<string, string> = {}
    for (const note of notes) {
      map[note._id] = note.title.trim() || "Untitled"
    }
    return map
  }, [notes])

  return {
    notes,
    notesById,
    noteTitleById,
    isLoading,
    isEmpty: isAuthenticated && !isLoading && notes.length === 0,
  }
}