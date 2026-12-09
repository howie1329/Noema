import type { Id } from "@convex/_generated/dataModel"
import Placeholder from "@tiptap/extension-placeholder"
import { Markdown } from "@tiptap/markdown"
import type { Editor } from "@tiptap/react"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { useConvexAuth } from "convex/react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { BlockGutter } from "@/components/shell/editor/block-gutter"
import { SlashCommand } from "@/components/shell/editor/slash-command-extension"
import type { DraftTabController } from "@/lib/draft-note"
import { NOTE_EDITOR_COLUMN_CLASS } from "@/lib/content-layout"
import { countWords, formatEditedAgo } from "@/lib/note-meta"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

import type { NoteSaveStatus } from "@/components/shell/note-editor"

import "./note-editor.css"

const SAVE_DEBOUNCE_MS = 500

type DraftNoteEditorProps = {
  draftId: string
  className?: string
  onSaveStatusChange?: (status: NoteSaveStatus) => void
  onDraftFieldsChange: (args: {
    title: string
    body: string
    userEditedTitle: boolean
    aiTitleAttempted: boolean
  }) => void
  onPromote: (args: {
    title: string
    body: string
  }) => Promise<Id<"notes">>
  registerTabController?: (
    tabId: string,
    controller: DraftTabController | null,
  ) => void
}

export function DraftNoteEditor({
  draftId,
  className,
  onSaveStatusChange,
  onDraftFieldsChange,
  onPromote,
  registerTabController,
}: DraftNoteEditorProps) {
  const { isAuthenticated } = useConvexAuth()
  const [title, setTitle] = useState("")
  const [userEditedTitle, setUserEditedTitle] = useState(false)
  const aiTitleAttemptedRef = useRef(false)
  const promotedNoteIdRef = useRef<Id<"notes"> | null>(null)
  const promotingRef = useRef(false)
  const titleRef = useRef(title)
  const editorRef = useRef<Editor | null>(null)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [lastEditedAt, setLastEditedAt] = useState(Date.now())
  const [wordCount, setWordCount] = useState(0)
  const [saveUiStatus, setSaveUiStatus] = useState<NoteSaveStatus>("saved")

  titleRef.current = title

  const reportSaveStatus = useCallback(
    (status: NoteSaveStatus) => {
      setSaveUiStatus(status)
      onSaveStatusChange?.(status)
    },
    [onSaveStatusChange],
  )

  const readBodyMarkdown = useCallback((): string => {
    const editor = editorRef.current
    if (editor && !editor.isDestroyed) {
      return editor.getMarkdown()
    }
    return ""
  }, [])

  const syncDraftFields = useCallback(() => {
    onDraftFieldsChange({
      title: titleRef.current,
      body: readBodyMarkdown(),
      userEditedTitle,
      aiTitleAttempted: aiTitleAttemptedRef.current,
    })
  }, [onDraftFieldsChange, readBodyMarkdown, userEditedTitle])

  const tryPromote = useCallback(async () => {
    if (promotingRef.current || promotedNoteIdRef.current) return
    const nextTitle = titleRef.current
    const nextBody = readBodyMarkdown()
    if (nextTitle.trim() === "" && nextBody.trim() === "") {
      reportSaveStatus("saved")
      return
    }
    if (!isAuthenticated) return

    promotingRef.current = true
    reportSaveStatus("saving")
    try {
      const noteId = await onPromote({ title: nextTitle, body: nextBody })
      promotedNoteIdRef.current = noteId
      reportSaveStatus("saved")
    } catch (error) {
      toastConvexError("Couldn't save note", error)
      reportSaveStatus("saving")
    } finally {
      promotingRef.current = false
    }
  }, [isAuthenticated, onPromote, readBodyMarkdown, reportSaveStatus])

  const flushSave = useCallback(async () => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current)
      debounceTimer.current = null
    }
    await tryPromote()
  }, [tryPromote])

  const scheduleSave = useCallback(() => {
    setLastEditedAt(Date.now())
    reportSaveStatus("saving")
    syncDraftFields()
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current)
    }
    debounceTimer.current = setTimeout(() => {
      debounceTimer.current = null
      void tryPromote()
    }, SAVE_DEBOUNCE_MS)
  }, [reportSaveStatus, syncDraftFields, tryPromote])

  const editor = useEditor({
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
    content: "",
    contentType: "markdown",
    editorProps: {
      attributes: {
        class: cn("note-tiptap-editor prose-noema w-full"),
        "aria-label": "Note body",
      },
    },
    onUpdate: ({ editor: instance }) => {
      setWordCount(countWords(instance.getMarkdown()))
      scheduleSave()
    },
  })

  editorRef.current = editor

  useEffect(() => {
    if (!registerTabController) return
    const controller: DraftTabController = {
      flush: flushSave,
      getSnapshot: () => ({
        title: titleRef.current,
        body: readBodyMarkdown(),
        userEditedTitle,
        aiTitleAttempted: aiTitleAttemptedRef.current,
        promotedNoteId: promotedNoteIdRef.current,
      }),
    }
    registerTabController(draftId, controller)
    return () => registerTabController(draftId, null)
  }, [
    draftId,
    flushSave,
    readBodyMarkdown,
    registerTabController,
    userEditedTitle,
  ])

  useEffect(() => {
    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current)
      }
    }
  }, [])

  const editedLabel = useMemo(
    () => formatEditedAgo(lastEditedAt),
    [lastEditedAt],
  )
  const wordLabel = wordCount === 1 ? "1 word" : `${wordCount} words`

  if (!editor) {
    return (
      <ScrollArea className={cn("note-editor-scroll h-full min-h-0 flex-1", className)}>
        <Skeleton className="mt-7 min-h-[50vh] w-full" />
      </ScrollArea>
    )
  }

  return (
    <ScrollArea className={cn("note-editor-scroll h-full min-h-0 flex-1", className)}>
      <article
        className={cn(
          "note-editor-article note-block-lane flex min-h-full flex-col pb-5 pt-7",
          NOTE_EDITOR_COLUMN_CLASS,
        )}
      >
        <input
          type="text"
          value={title}
          onChange={(event) => {
            const value = event.target.value
            setTitle(value)
            if (value.trim()) {
              setUserEditedTitle(true)
            } else {
              setUserEditedTitle(false)
              aiTitleAttemptedRef.current = false
            }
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
          ) : null}
        </p>
        <div
          className="note-editor-surface mt-5"
          onMouseDown={(event) => {
            if (event.target !== event.currentTarget) return
            if (event.button !== 0) return
            event.preventDefault()
            editor.chain().focus("end").run()
          }}
        >
          <BlockGutter editor={editor} />
          <EditorContent editor={editor} className="note-editor-content" />
        </div>
      </article>
    </ScrollArea>
  )
}