import { FileText, Loader2 } from "lucide-react"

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
}

export function NotesLibraryEmpty({ variant, state }: NotesLibraryEmptyProps) {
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
    ? "Your workspace is empty."
    : "Your workspace doesn't have any notes yet. Creating notes in the app is coming soon."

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
    </Empty>
  )
}