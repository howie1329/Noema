import { BookOpen, FolderKanban, MessageSquare, Plus } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"

type WorkspaceMainEmptyProps = {
  isAuthenticated: boolean
  onCreateNote?: () => void
  createNotePending?: boolean
}

export function WorkspaceMainEmpty({
  isAuthenticated,
  onCreateNote,
  createNotePending = false,
}: WorkspaceMainEmptyProps) {
  if (!isAuthenticated) {
    return (
      <Empty className="min-h-[16rem] flex-1 border-0">
        <EmptyHeader>
          <EmptyTitle>Sign in to open notes and chats</EmptyTitle>
          <EmptyDescription>
            Your workspace tabs will appear here after you sign in.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }

  return (
    <Empty className="min-h-[16rem] flex-1 border-0">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <BookOpen className="size-5" aria-hidden />
        </EmptyMedia>
        <EmptyTitle>No open tabs</EmptyTitle>
        <EmptyDescription>
          Open a note, chat, or project from the sidebar — or use{" "}
          <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
            <BookOpen className="inline size-3" /> Library
          </span>
          ,{" "}
          <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
            <MessageSquare className="inline size-3" /> Chats
          </span>
          , or{" "}
          <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
            <FolderKanban className="inline size-3" /> Projects
          </span>
          .
        </EmptyDescription>
      </EmptyHeader>
      {onCreateNote ? (
        <Button
          type="button"
          size="sm"
          className="mt-2"
          disabled={createNotePending}
          onClick={() => onCreateNote()}
        >
          <Plus className="size-3.5" />
          New note
        </Button>
      ) : null}
    </Empty>
  )
}