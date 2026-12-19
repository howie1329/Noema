import type { Editor } from "@tiptap/react"
import { CurrentBlockMenu } from "./editor/block-gutter"
import { useLayoutEffect, useRef, type ReactNode } from "react"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import type { NoteSaveStatus } from "@/lib/quiet-save-status"
import { cn } from "@workspace/ui/lib/utils"
import { Skeleton } from "@workspace/ui/components/skeleton"

export function NoteTitle({
  value,
  onChange,
  onBlur,
  onEnter,
}: {
  value: string
  onChange: (title: string) => void
  onBlur: () => void
  onEnter: () => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const field = ref.current!
    const resize = () => {
      field.style.height = "auto"
      field.style.height = field.scrollHeight + "px"
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(field.parentElement!)
    return () => observer.disconnect()
  }, [value])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder="Untitled"
      aria-label="Note title"
      className="note-title w-full shrink-0 resize-none overflow-hidden border-0 bg-transparent p-0 outline-none"
      onChange={(event) =>
        onChange(event.target.value.replace(/[\r\n]+/g, " "))
      }
      onBlur={onBlur}
      onKeyDown={(event) => {
        if (
          event.key === "Enter" &&
          !event.nativeEvent.isComposing &&
          event.keyCode !== 229
        ) {
          event.preventDefault()
          onEnter()
        }
      }}
    />
  )
}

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

export function NotePage({
  editor,
  children,
  wordCount,
  status,
  onRetry,
  draft = false,
  className,
}: {
  editor: Editor
  children: ReactNode
  wordCount: number
  status: NoteSaveStatus | "conflict"
  onRetry: () => void
  draft?: boolean
  className?: string
}) {
  return (
    <div
      className={cn(
        "note-editor-scroll flex min-h-0 min-w-0 flex-1 flex-col",
        className
      )}
    >
      <ScrollArea className="min-h-0 flex-1">
        <article className="note-editor-article flex flex-col">
          {children}
        </article>
      </ScrollArea>
      <footer className="note-footer flex shrink-0 items-center justify-end gap-2 px-4 py-2">
        <CurrentBlockMenu editor={editor} />
        <span>
          {wordCount} {wordCount === 1 ? "word" : "words"}
        </span>
        <span aria-hidden>·</span>
        {status === "error" ? (
          <span data-save-error="" role="alert" className="text-destructive">
            Couldn&apos;t save changes.{" "}
            <button type="button" className="underline" onClick={onRetry}>
              Retry
            </button>
          </span>
        ) : (
          <span role="status">
            {status === "conflict"
              ? "Unsaved draft"
              : status === "saving"
                ? "Saving…"
                : draft
                  ? "Draft"
                  : "Saved"}
          </span>
        )}
      </footer>
    </div>
  )
}
