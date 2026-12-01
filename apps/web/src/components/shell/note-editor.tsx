import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import Placeholder from "@tiptap/extension-placeholder"
import { Markdown } from "@tiptap/markdown"
import type { Editor } from "@tiptap/react"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { FileQuestion } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"
import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { NOTE_EDITOR_COLUMN_CLASS } from "@/lib/content-layout"
import { countWords, formatEditedAgo } from "@/lib/note-meta"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

import { SlashCommand } from "@/components/shell/editor/slash-command-extension"

import "./note-editor.css"

export type NoteSaveStatus = "saving" | "saved"

type NoteEditorProps = {
  noteId: Id<"notes">
  className?: string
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
    <div
      className={cn(
        "note-editor-article space-y-4 pb-5 pt-7",
        NOTE_EDITOR_COLUMN_CLASS,
      )}
    >
      <Skeleton className="h-9 w-2/3 max-w-md" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
    </div>
  )
}

type NoteEditorContentProps = {
  note: Doc<"notes">
  noteId: Id<"notes">
  onSaveStatusChange?: (status: NoteSaveStatus) => void
}

function NoteEditorContent({
  note,
  noteId,
  onSaveStatusChange,
}: NoteEditorContentProps) {
  const { isAuthenticated } = useConvexAuth()
  const updateNote = useMutation(api.notes.update)

  const [title, setTitle] = useState(note.title)
  const savedSnapshot = useRef({ title: note.title, body: note.body })
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncedFromServerNoteId = useRef<Id<"notes"> | null>(null)
  const titleRef = useRef(title)
  const editorRef = useRef<Editor | null>(null)
  const latestBodyMarkdownRef = useRef(note.body)
  const [wordCount, setWordCount] = useState(() => countWords(note.body))
  const [lastEditedAt, setLastEditedAt] = useState(note.updatedAt)
  const [saveUiStatus, setSaveUiStatus] = useState<NoteSaveStatus>("saved")
  const [savedLabelVisible, setSavedLabelVisible] = useState(false)
  const [savedLabelOpaque, setSavedLabelOpaque] = useState(true)
  const [relativeTick, setRelativeTick] = useState(0)
  const prevSaveUiStatus = useRef<NoteSaveStatus>("saved")

  titleRef.current = title

  const scheduleSaveRef = useRef<(() => void) | null>(null)

  const reportSaveStatus = useCallback(
    (status: NoteSaveStatus) => {
      setSaveUiStatus(status)
      onSaveStatusChange?.(status)
    },
    [onSaveStatusChange],
  )

  useEffect(() => {
    const wasSaving = prevSaveUiStatus.current === "saving"
    prevSaveUiStatus.current = saveUiStatus
    if (wasSaving && saveUiStatus === "saved") {
      setSavedLabelVisible(true)
      setSavedLabelOpaque(true)
      const fadeTimer = window.setTimeout(() => {
        setSavedLabelOpaque(false)
      }, 500)
      const hideTimer = window.setTimeout(() => {
        setSavedLabelVisible(false)
      }, 1_000)
      return () => {
        window.clearTimeout(fadeTimer)
        window.clearTimeout(hideTimer)
      }
    }
    if (saveUiStatus === "saving") {
      setSavedLabelVisible(false)
      setSavedLabelOpaque(true)
    }
  }, [saveUiStatus])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setRelativeTick((tick) => tick + 1)
    }, 30_000)
    return () => window.clearInterval(interval)
  }, [])

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit,
        Markdown,
        SlashCommand,
        Placeholder.configure({
          placeholder: "Start writing…",
          emptyEditorClass: "is-editor-empty",
        }),
      ],
      content: note.body,
      contentType: "markdown",
      editorProps: {
        attributes: {
          class: cn("note-tiptap-editor prose-noema w-full"),
          "aria-label": "Note body",
        },
      },
    },
    [noteId],
  )

  editorRef.current = editor

  const readBodyMarkdown = useCallback((): string => {
    const editor = editorRef.current
    if (editor && !editor.isDestroyed) {
      const markdown = editor.getMarkdown()
      latestBodyMarkdownRef.current = markdown
      return markdown
    }
    return latestBodyMarkdownRef.current
  }, [])

  const persistDraft = useCallback(
    async (targetNoteId: Id<"notes">) => {
      if (!isAuthenticated) return
      if (syncedFromServerNoteId.current !== targetNoteId) return

      const nextTitle = titleRef.current
      const nextBody = readBodyMarkdown()
      const { title: savedTitle, body: savedBody } = savedSnapshot.current

      if (
        nextBody.trim() === "" &&
        savedBody.trim() !== "" &&
        latestBodyMarkdownRef.current.trim() !== ""
      ) {
        return
      }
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
        setLastEditedAt(Date.now())
        reportSaveStatus("saved")
      } catch (error) {
        savedSnapshot.current = { title: savedTitle, body: savedBody }
        reportSaveStatus("saving")
        toastConvexError("Couldn't save note", error)
      }
    },
    [isAuthenticated, readBodyMarkdown, reportSaveStatus, updateNote],
  )

  const flushSave = useCallback(() => {
    void persistDraft(noteId)
  }, [noteId, persistDraft])

  const scheduleSave = useCallback(() => {
    setLastEditedAt(Date.now())
    reportSaveStatus("saving")
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current)
    }
    debounceTimer.current = setTimeout(() => {
      debounceTimer.current = null
      void flushSave()
    }, SAVE_DEBOUNCE_MS)
  }, [flushSave, reportSaveStatus])

  scheduleSaveRef.current = scheduleSave

  useEffect(() => {
    reportSaveStatus("saved")
    syncedFromServerNoteId.current = null
  }, [noteId, reportSaveStatus])

  useEffect(() => {
    if (!editor || note._id !== noteId) return
    if (syncedFromServerNoteId.current === noteId) return

    editor.commands.setContent(note.body, { contentType: "markdown" })
    setTitle(note.title)
    savedSnapshot.current = { title: note.title, body: note.body }
    latestBodyMarkdownRef.current = note.body
    syncedFromServerNoteId.current = noteId
    setWordCount(countWords(note.body))
    setLastEditedAt(note.updatedAt)
    reportSaveStatus("saved")
  }, [editor, note, noteId, reportSaveStatus])

  useEffect(() => {
    if (!editor) return

    const onEditorUpdate = () => {
      latestBodyMarkdownRef.current = editor.getMarkdown()
      setWordCount(countWords(latestBodyMarkdownRef.current))
      scheduleSaveRef.current?.()
    }

    editor.on("update", onEditorUpdate)
    return () => {
      editor.off("update", onEditorUpdate)
    }
  }, [editor])

  useEffect(() => {
    const noteIdAtMount = noteId
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current)
        debounceTimer.current = null
      }
      if (syncedFromServerNoteId.current !== noteIdAtMount) {
        return
      }
      readBodyMarkdown()
      void persistDraft(noteIdAtMount)
    }
  }, [noteId, persistDraft, readBodyMarkdown])

  const displayEditedAt = Math.max(lastEditedAt, note.updatedAt)
  const editedLabel = useMemo(
    () => formatEditedAgo(displayEditedAt),
    [displayEditedAt, relativeTick],
  )
  const wordLabel = wordCount === 1 ? "1 word" : `${wordCount} words`

  const handleEditorSurfaceMouseDown = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (event.target !== event.currentTarget) return
      if (event.button !== 0) return
      event.preventDefault()
      const instance = editorRef.current
      if (!instance || instance.isDestroyed) return
      instance.chain().focus("end").run()
    },
    [],
  )

  if (!editor) {
    return (
      <div
        className={cn(
          "note-editor-article flex min-h-full flex-col pb-5 pt-7",
          NOTE_EDITOR_COLUMN_CLASS,
        )}
      >
        <Skeleton className="mt-5 min-h-[50vh] w-full flex-1" />
      </div>
    )
  }

  return (
    <article
      className={cn(
        "note-editor-article flex min-h-full flex-col pb-5 pt-7",
        NOTE_EDITOR_COLUMN_CLASS,
      )}
    >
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
          "prose-noema-heading shrink-0 w-full border-0 bg-transparent p-0 text-[1.875rem] leading-[1.2] text-foreground outline-none",
          "placeholder:text-muted-foreground/60",
          "rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        )}
        aria-label="Note title"
      />
      <p
        className="mt-2.5 font-sans text-xs leading-relaxed text-muted-foreground"
        aria-live="polite"
      >
        <span>
          Edited {editedLabel} · {wordLabel}
        </span>
        {saveUiStatus === "saving" ? (
          <span className="text-muted-foreground/90"> · Saving…</span>
        ) : savedLabelVisible ? (
          <span
            className={cn(
              "text-muted-foreground/85 transition-opacity duration-500",
              savedLabelOpaque ? "opacity-100" : "opacity-0",
            )}
          >
            {" "}
            · Saved
          </span>
        ) : null}
      </p>
      <div
        className="note-editor-surface mt-5"
        onMouseDown={handleEditorSurfaceMouseDown}
      >
        <EditorContent editor={editor} className="note-editor-content" />
      </div>
      <footer className="mt-auto shrink-0 pt-8 pb-2 font-sans text-xs text-muted-foreground">
        Created {formatTimestamp(note._creationTime)} · Updated{" "}
        {formatTimestamp(note.updatedAt)}
      </footer>
    </article>
  )
}

export function NoteEditor({
  noteId,
  className,
  onSaveStatusChange,
}: NoteEditorProps) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()
  const note = useQuery(
    api.notes.get,
    isAuthenticated ? { noteId } : "skip",
  )

  const scrollClassName = cn("note-editor-scroll h-full min-h-0 flex-1", className)

  if (authLoading || (isAuthenticated && note === undefined)) {
    return (
      <ScrollArea className={scrollClassName}>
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
    <ScrollArea className={scrollClassName}>
      <NoteEditorContent
        key={noteId}
        noteId={noteId}
        note={note}
        onSaveStatusChange={onSaveStatusChange}
      />
    </ScrollArea>
  )
}