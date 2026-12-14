import { useEffect, useMemo, useState } from "react"

import { Skeleton } from "@workspace/ui/components/skeleton"
import { formatEditedAgo } from "@/lib/note-meta"
import { cn } from "@workspace/ui/lib/utils"

export const noteTitleInputClassName = cn(
  "note-title w-full shrink-0 border-0 bg-transparent p-0 outline-none",
  "placeholder:text-muted-foreground/60",
  "rounded-none focus-visible:ring-0",
)

export function NoteEditorSkeleton() {
  return (
    <div className="note-editor-article space-y-4">
      <Skeleton className="note-title h-[1.2em] w-2/3 max-w-md" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  )
}

export function NoteSaveError({ onRetry }: { onRetry: () => void }) {
  return (
    <p
      className="sticky top-0 z-10 mb-3 bg-editor py-1 font-sans text-xs text-destructive"
      role="alert"
    >
      Couldn&apos;t save this note.{" "}
      <button
        type="button"
        className="underline underline-offset-2 hover:text-destructive/80"
        onClick={onRetry}
      >
        Retry
      </button>
    </p>
  )
}

export function NotePageFooter({
  wordCount,
  editedAt,
  onShowHistory,
}: {
  wordCount: number
  editedAt?: number
  onShowHistory?: () => void
}) {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTick((value) => value + 1)
    }, 30_000)
    return () => window.clearInterval(interval)
  }, [])

  const editedLabel = useMemo(() => {
    if (editedAt === undefined) return ""
    return formatEditedAgo(editedAt)
  }, [editedAt, tick])

  const showWords = wordCount > 0
  if (!showWords && !onShowHistory) return null

  const wordLabel = wordCount === 1 ? "1 word" : `${wordCount} words`

  return (
    <p className="note-footer mt-8">
      {showWords ? <span>{wordLabel}</span> : null}
      {showWords && editedAt !== undefined ? (
        <span> · Edited {editedLabel}</span>
      ) : null}
      {onShowHistory ? (
        <button
          type="button"
          className={cn(
            "underline-offset-2 hover:underline",
            showWords ? "ml-2" : "",
          )}
          onClick={onShowHistory}
        >
          History
        </button>
      ) : null}
    </p>
  )
}
