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
import { Skeleton } from "@workspace/ui/components/skeleton"
import { CONTENT_COLUMN_CLASS } from "@/lib/content-layout"
import { cn } from "@workspace/ui/lib/utils"

type NoteViewProps = {
  noteId: Id<"notes">
}

function formatTimestamp(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms))
}

function NoteViewSkeleton() {
  return (
    <div className={cn("space-y-4 pb-5 pt-7", CONTENT_COLUMN_CLASS)}>
      <Skeleton className="h-9 w-2/3 max-w-md" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  )
}

export function NoteView({ noteId }: NoteViewProps) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()
  const note = useQuery(
    api.notes.get,
    isAuthenticated ? { noteId } : "skip",
  )

  if (authLoading || (isAuthenticated && note === undefined)) {
    return (
      <ScrollArea className="h-full min-h-0 flex-1">
        <NoteViewSkeleton />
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
    <ScrollArea className="h-full min-h-0 flex-1">
      <article className={cn("pb-5 pt-7", CONTENT_COLUMN_CLASS)}>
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