import type { Id } from "@convex/_generated/dataModel"
import Placeholder from "@tiptap/extension-placeholder"
import { Markdown } from "@tiptap/markdown"
import type { Editor } from "@tiptap/react"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { useConvexAuth } from "convex/react"
import { useCallback, useEffect, useRef, useState } from "react"

import { ScrollArea } from "@workspace/ui/components/scroll-area"
import { SelectionToolbar } from "./editor/selection-toolbar"
import { BlockGutter } from "@/components/shell/editor/block-gutter"
import { SlashCommand } from "@/components/shell/editor/slash-command-extension"
import { noteEditorPlaceholder } from "@/components/shell/editor/mention-items"
import { useMentionExtension } from "@/components/shell/editor/mention-extension"
import type { MentionTarget } from "@/lib/open-mention"
import {
  NotePage,
  NoteEditorSkeleton,
  NoteTitle,
} from "@/components/shell/note-page-chrome"
import type { DraftTabController } from "@/lib/draft-note"
import { countWords } from "@/lib/note-meta"
import type { NoteSaveStatus } from "@/lib/quiet-save-status"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

import "./note-editor.css"

const SAVE_DEBOUNCE_MS = 500

type DraftNoteEditorProps = {
  draftId: string
  className?: string
  onDraftFieldsChange: (args: {
    title: string
    body: string
    userEditedTitle: boolean
    aiTitleAttempted: boolean
  }) => void
  onPromote: (args: { title: string; body: string }) => Promise<Id<"notes">>
  projectId?: Id<"projects">
  onOpenMention?: (target: MentionTarget) => void
  registerTabController?: (
    tabId: string,
    controller: DraftTabController | null,
  ) => void
}

export function DraftNoteEditor({
  draftId,
  className,
  onDraftFieldsChange,
  onPromote,
  projectId,
  onOpenMention,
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
  const [wordCount, setWordCount] = useState(0)
  const [saveUiStatus, reportSaveStatus] = useState<NoteSaveStatus>("saved")

  titleRef.current = title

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
      reportSaveStatus("error")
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

  const mentionExtension = useMentionExtension({
    projectId,
    onOpen: onOpenMention,
  })

  const scheduleSave = useCallback(() => {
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
      StarterKit.configure({
        dropcursor: { color: "var(--muted-foreground)", width: 2 },
        link: { protocols: ["noema"] },
      }),
      Markdown,
      SlashCommand,
      mentionExtension,
      Placeholder.configure({
        placeholder: noteEditorPlaceholder,
        emptyEditorClass: "is-editor-empty",
      }),
    ],
    content: "",
    contentType: "markdown",
    editorProps: {
      attributes: {
        class: cn("note-tiptap-editor note-body w-full"),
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
      captureDraft: (initialTitle, initialBody) => {
        const instance = editorRef.current
        const field = document.activeElement
        const body = readBodyMarkdown()
        const content = {
          title: titleRef.current,
          body,
          changed: initialTitle !== titleRef.current || initialBody !== body,
        }
        if (!instance || instance.isDestroyed) return content
        if (instance.isFocused) {
          const { from, to } = instance.state.selection
          return { ...content, selection: { field: "body", from, to } }
        }
        if (
          field instanceof HTMLTextAreaElement &&
          field ===
            instance.view.dom.closest("article")?.querySelector(".note-title")
        ) {
          return {
            ...content,
            selection: {
              field: "title",
              from: field.selectionStart,
              to: field.selectionEnd,
            },
          }
        }
        return content
      },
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

  if (!editor) {
    return (
      <ScrollArea
        className={cn("note-editor-scroll h-full min-h-0 flex-1", className)}
      >
        <NoteEditorSkeleton />
      </ScrollArea>
    )
  }

  return (
    <NotePage
      editor={editor}
      className={className}
      wordCount={wordCount}
      status={saveUiStatus}
      onRetry={() => void flushSave()}
      draft
    >
      <NoteTitle
        value={title}
        onEnter={() => editor.commands.focus("start")}
        onChange={(value) => {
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
      />
      <div
        className="note-editor-surface"
        onMouseDown={(event) => {
          if (event.target !== event.currentTarget) return
          if (event.button !== 0) return
          event.preventDefault()
          editor.chain().focus("end").run()
        }}
      >
        <BlockGutter editor={editor} />
        <SelectionToolbar editor={editor} />
        <EditorContent editor={editor} className="note-editor-content" />
      </div>
    </NotePage>
  )
}
