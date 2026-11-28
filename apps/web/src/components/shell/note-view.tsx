import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useQuery } from "convex/react"

import { ScrollArea } from "@workspace/ui/components/scroll-area"

type NoteViewProps = {
  noteId: Id<"notes">
}

function formatTimestamp(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms))
}

export function NoteView({ noteId }: NoteViewProps) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()
  const note = useQuery(
    api.notes.get,
    isAuthenticated ? { noteId } : "skip",
  )

  if (authLoading || (isAuthenticated && note === undefined)) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Loading note…
      </div>
    )
  }

  if (!note) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
        Note not found.
      </div>
    )
  }

  return (
    <ScrollArea className="h-full min-h-0 flex-1">
      <article className="mx-auto w-full max-w-[720px] px-5 py-5">
        <h1 className="prose-noema-heading text-[1.875rem] leading-[1.2] text-foreground">
          {note.title.trim() || "Untitled"}
        </h1>
        {note.body ? (
          <div className="prose-noema mt-6 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {note.body}
          </div>
        ) : (
          <p className="mt-6 text-sm text-muted-foreground">No content yet.</p>
        )}
        <p className="mt-8 text-[11px] text-muted-foreground">
          Created {formatTimestamp(note._creationTime)} · Updated{" "}
          {formatTimestamp(note.updatedAt)}
        </p>
      </article>
    </ScrollArea>
  )
}