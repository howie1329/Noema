import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useQuery } from "convex/react"
import { FileQuestion } from "lucide-react"

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { NoteEditorSkeleton } from "./note-page-chrome"
import "./note-editor.css"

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
      <ScrollArea className="note-editor-scroll h-full min-h-0 flex-1">
        <NoteEditorSkeleton />
      </ScrollArea>
    )
  }

  if (!note) {
    return (
      <Empty className="min-h-[16rem] flex-1 border-0">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FileQuestion className="size-5" aria-hidden />
          </EmptyMedia>
          <EmptyTitle>This note isn&apos;t available</EmptyTitle>
          <EmptyDescription>
            It may have been deleted or you may not have access.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <ScrollArea className="note-editor-scroll h-full min-h-0 flex-1">
      <article className="note-editor-article">
        <h1 className="note-title">
          {note.title.trim() || "Untitled"}
        </h1>
        {note.body ? (
          <div className="note-body whitespace-pre-wrap">
            {note.body}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No content yet.</p>
        )}
        <p className="note-footer mt-8">
          Created {formatTimestamp(note._creationTime)} · Updated{" "}
          {formatTimestamp(note.updatedAt)}
        </p>
      </article>
    </ScrollArea>
  )
}
