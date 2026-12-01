import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import Placeholder from "@tiptap/extension-placeholder"
import { Markdown } from "@tiptap/markdown"
import type { Editor } from "@tiptap/react"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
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
    <div className="note-editor-article mx-auto w-full max-w-[720px] space-y-4 px-5 py-5">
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

  titleRef.current = title

  const scheduleSaveRef = useRef<(() => void) | null>(null)

  const reportSaveStatus = useCallback(
    (status: NoteSaveStatus) => {
      onSaveStatusChange?.(status)
    },
    [onSaveStatusChange],
  )

  const editor = useEditor(
    {
      immediatelyRender: false,
      extensions: [
        StarterKit,
        Markdown,
        SlashCommand,
        Placeholder.configure({
          placeholder: "Start writing… (type / for blocks)",
          emptyEditorClass: "is-editor-empty",
        }),
      ],
      content: note.body,
      contentType: "markdown",
      editorProps: {
        attributes: {
          class: cn("note-tiptap-editor prose-noema mt-6 w-full"),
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
    reportSaveStatus("saved")
  }, [editor, note, noteId, reportSaveStatus])

  useEffect(() => {
    if (!editor) return

    const onEditorUpdate = () => {
      latestBodyMarkdownRef.current = editor.getMarkdown()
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

  if (!editor) {
    return (
      <div className="note-editor-article mx-auto flex min-h-full w-full max-w-[720px] flex-col px-5 py-5">
        <Skeleton className="mt-6 min-h-[50vh] w-full flex-1" />
      </div>
    )
  }

  return (
    <article className="note-editor-article mx-auto flex min-h-full w-full max-w-[720px] flex-col px-5 py-5">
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
        )}
        aria-label="Note title"
      />
      <EditorContent editor={editor} className="note-editor-surface" />
      <footer className="mt-auto shrink-0 border-t border-border/30 pt-6 pb-2 text-[11px] text-muted-foreground">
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