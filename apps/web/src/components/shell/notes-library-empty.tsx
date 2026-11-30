import { FileText, Loader2, Plus } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { cn } from "@workspace/ui/lib/utils"

type NotesLibraryEmptyProps = {
  variant: "sidebar" | "main"
  state: "loading" | "empty"
  onCreateNote?: () => void
  createNotePending?: boolean
}

export function NotesLibraryEmpty({
  variant,
  state,
  onCreateNote,
  createNotePending = false,
}: NotesLibraryEmptyProps) {
  const isSidebar = variant === "sidebar"

  if (state === "loading") {
    if (isSidebar) {
      return (
        <p className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Loading notes…
        </p>
      )
    }

    return (
      <Empty className="min-h-[12rem] border-0 p-8">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Loader2 className="size-5 animate-spin" aria-hidden />
          </EmptyMedia>
          <EmptyTitle>Loading notes</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }

  const title = "No notes yet"
  const description = isSidebar
    ? "Use + → New Note to add one."
    : "Create your first note with + → New Note in the sidebar, or use the button below."

  if (isSidebar) {
    return (
      <div className={cn("px-2 py-1.5 text-xs text-muted-foreground")}>
        <p className="font-medium text-foreground">{title}</p>
        <p className="mt-0.5 leading-snug">{description}</p>
      </div>
    )
  }

  return (
    <Empty className="min-h-[16rem] flex-1 border-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileText className="size-5" aria-hidden />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      {onCreateNote ? (
        <Button
          type="button"
          size="sm"
          className="mt-2"
          disabled={createNotePending}
          onClick={() => onCreateNote()}
        >
          <Plus className="size-3.5" aria-hidden />
          New note
        </Button>
      ) : null}
    </Empty>
  )
}