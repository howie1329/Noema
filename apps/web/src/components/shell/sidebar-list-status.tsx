import { AlertCircle, Loader2 } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

export type SidebarListKind = "notes" | "chats" | "home-notes" | "home-chats"

type SidebarListStatusProps = {
  state: "loading" | "empty" | "error" | "signed-out"
  kind: SidebarListKind
  onRetry?: () => void
  className?: string
}

const LOADING_LABEL: Record<SidebarListKind, string> = {
  notes: "Loading notes…",
  chats: "Loading chats…",
  "home-notes": "Loading notes…",
  "home-chats": "Loading chats…",
}

const EMPTY_COPY: Record<
  SidebarListKind,
  { title: string; description: string }
> = {
  notes: {
    title: "No notes yet",
    description: "Use + → New Note to add one.",
  },
  chats: {
    title: "No chats yet",
    description: "Use + → New Chat to start one.",
  },
  "home-notes": {
    title: "No notes yet",
    description: "Use + → New Note to add one.",
  },
  "home-chats": {
    title: "No chats yet",
    description: "Use + → New Chat to start one.",
  },
}

export function SidebarListStatus({
  state,
  kind,
  onRetry,
  className,
}: SidebarListStatusProps) {
  if (state === "signed-out") {
    return (
      <p
        className={cn(
          "px-2 py-1.5 text-xs leading-snug text-muted-foreground",
          className,
        )}
      >
        Sign in to see your notes and chats.
      </p>
    )
  }

  if (state === "loading") {
    return (
      <p
        className={cn(
          "flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground",
          className,
        )}
      >
        <Loader2 className="size-3.5 shrink-0 animate-spin" aria-hidden />
        {LOADING_LABEL[kind]}
      </p>
    )
  }

  if (state === "error") {
    return (
      <div
        className={cn(
          "space-y-2 px-2 py-1.5 text-xs text-muted-foreground",
          className,
        )}
      >
        <p className="flex items-start gap-2 text-foreground">
          <AlertCircle
            className="mt-0.5 size-3.5 shrink-0 text-destructive"
            aria-hidden
          />
          <span>Couldn&apos;t load this list. Check your connection and try again.</span>
        </p>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={onRetry}
          >
            Retry
          </Button>
        ) : null}
      </div>
    )
  }

  const { title, description } = EMPTY_COPY[kind]
  return (
    <div className={cn("px-2 py-1.5 text-xs text-muted-foreground", className)}>
      <p className="font-medium text-foreground">{title}</p>
      <p className="mt-0.5 leading-snug">{description}</p>
    </div>
  )
}