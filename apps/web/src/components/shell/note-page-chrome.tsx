import { useEffect, useMemo, useState } from "react"

import { formatEditedAgo } from "@/lib/note-meta"
import { cn } from "@workspace/ui/lib/utils"

export const noteTitleInputClassName = cn(
  "prose-noema-heading w-full shrink-0 border-0 bg-transparent p-0 text-[1.875rem] leading-[1.2] text-foreground outline-none",
  "placeholder:text-muted-foreground/60",
  "rounded-none focus-visible:ring-0",
)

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
    <p className="mt-8 font-sans text-xs leading-relaxed text-muted-foreground/80">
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
