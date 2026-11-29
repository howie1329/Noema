import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { FileQuestion } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { Textarea } from "@workspace/ui/components/textarea"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

export type NoteSaveStatus = "saving" | "saved"

type NoteEditorProps = {
  noteId: Id<"notes">
  onSaveStatusChange?: (status: NoteSaveStatus) => void
}

const SAVE_DEBOUNCE_MS = 500

function formatTimestamp(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms))
}

function NoteEditorSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[720px] space-y-4 px-5 py-5">
      <Skeleton className="h-9 w-2/3 max-w-md" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  )
}

export function NoteEditor({ noteId, onSaveStatusChange }: NoteEditorProps) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()
  const note = useQuery(
    api.notes.get,
    isAuthenticated ? { noteId } : "skip",
  )
  const updateNote = useMutation(api.notes.update)

  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const savedSnapshot = useRef({ title: "", body: "" })
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncedFromServerNoteId = useRef<Id<"notes"> | null>(null)
  const titleRef = useRef(title)
  const bodyRef = useRef(body)

  titleRef.current = title
  bodyRef.current = body

  const reportSaveStatus = useCallback(
    (status: NoteSaveStatus) => {
      onSaveStatusChange?.(status)
    },
    [onSaveStatusChange],
  )

  useEffect(() => {
    reportSaveStatus("saved")
    syncedFromServerNoteId.current = null
  }, [noteId, reportSaveStatus])

  useEffect(() => {
    if (!note || note._id !== noteId) return

    const isInitialLoad = syncedFromServerNoteId.current !== noteId
    const hasPendingDebounce = debounceTimer.current !== null
    const isDirty =
      titleRef.current !== savedSnapshot.current.title ||
      bodyRef.current !== savedSnapshot.current.body

    if (isInitialLoad) {
      setTitle(note.title)
      setBody(note.body)
      savedSnapshot.current = { title: note.title, body: note.body }
      syncedFromServerNoteId.current = noteId
      reportSaveStatus("saved")
      return
    }

    if (hasPendingDebounce || isDirty) {
      return
    }

    setTitle(note.title)
    setBody(note.body)
    savedSnapshot.current = { title: note.title, body: note.body }
    reportSaveStatus("saved")
  }, [note, noteId, reportSaveStatus])

  const persistDraft = useCallback(
    async (targetNoteId: Id<"notes">) => {
      if (!isAuthenticated) return

      const nextTitle = titleRef.current
      const nextBody = bodyRef.current
      const { title: savedTitle, body: savedBody } = savedSnapshot.current
      if (nextTitle === savedTitle && nextBody === savedBody) {
        reportSaveStatus("saved")
        return
      }

      reportSaveStatus("saving")
      savedSnapshot.current = { title: nextTitle, body: nextBody }

      try {
        await updateNote({
          noteId: targetNoteId,
          title: nextTitle,
          body: nextBody,
        })
        reportSaveStatus("saved")
      } catch (error) {
        savedSnapshot.current = { title: savedTitle, body: savedBody }
        reportSaveStatus("saving")
        toastConvexError("Couldn't save note", error)
      }
    },
    [isAuthenticated, reportSaveStatus, updateNote],
  )

  const flushSave = useCallback(() => {
    void persistDraft(noteId)
  }, [noteId, persistDraft])

  const scheduleSave = useCallback(() => {
    reportSaveStatus("saving")
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current)
    }
    debounceTimer.current = setTimeout(() => {
      debounceTimer.current = null
      void flushSave()
    }, SAVE_DEBOUNCE_MS)
  }, [flushSave, reportSaveStatus])

  useEffect(() => {
    const noteIdAtMount = noteId
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current)
        debounceTimer.current = null
      }
      void persistDraft(noteIdAtMount)
    }
  }, [noteId, persistDraft])

  if (authLoading || (isAuthenticated && note === undefined)) {
    return (
      <ScrollArea className="h-full min-h-0 flex-1">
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
    <ScrollArea className="h-full min-h-0 flex-1">
      <article className="mx-auto flex w-full max-w-[720px] flex-col px-5 py-5">
        <input
          type="text"
          value={title}
          onChange={(event) => {
            setTitle(event.target.value)
            scheduleSave()
          }}
          onBlur={() => void flushSave()}
          placeholder="Untitled"
          className={cn(
            "prose-noema-heading w-full border-0 bg-transparent p-0 text-[1.875rem] leading-[1.2] text-foreground outline-none",
            "placeholder:text-muted-foreground/60",
          )}
          aria-label="Note title"
        />
        <Textarea
          value={body}
          onChange={(event) => {
            setBody(event.target.value)
            scheduleSave()
          }}
          onBlur={() => void flushSave()}
          placeholder="Start writing…"
          className="prose-noema mt-6 min-h-[12rem] resize-none border-0 bg-transparent p-0 text-sm leading-relaxed shadow-none focus-visible:ring-0"
          aria-label="Note body"
        />
        <p className="mt-8 text-[11px] text-muted-foreground">
          Created {formatTimestamp(note._creationTime)} · Updated{" "}
          {formatTimestamp(note.updatedAt)}
        </p>
      </article>
    </ScrollArea>
  )
}