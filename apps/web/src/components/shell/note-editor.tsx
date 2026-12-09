import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import Placeholder from "@tiptap/extension-placeholder"
import { Markdown } from "@tiptap/markdown"
import type { Editor } from "@tiptap/react"
import { EditorContent, useEditor } from "@tiptap/react"
import { TextSelection } from "@tiptap/pm/state"
import StarterKit from "@tiptap/starter-kit"
import { useAuth } from "@clerk/tanstack-react-start"
import { useConvexAuth, useMutation, useQuery } from "convex/react"
import { FileQuestion } from "lucide-react"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"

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
import { serverBodySync } from "@/lib/note-body-sync"
import {
  rangesForMarkdown,
  spliceAiEdits,
  type AiEditSpan,
} from "@/lib/ai-edit-splice"
import {
  registerOpenNoteEditor,
  takeAiEditHighlight,
  type OpenNoteEditor,
} from "@/lib/open-note-editor"
import {
  noteHistoryNoteId,
  requestNoteHistory,
  subscribeNoteHistory,
} from "@/lib/open-note-focus"
import { countWords, formatEditedAgo } from "@/lib/note-meta"
import type { DraftTabController } from "@/lib/draft-note"
import { maybeSuggestAiTitle } from "@/lib/note-title-assistant"
import { toastConvexError } from "@/lib/toast-convex-error"
import { toast } from "@workspace/ui/components/sonner"
import { cn } from "@workspace/ui/lib/utils"

import {
  collectNoemaAskIds,
  createNoemaAskExtension,
  reinsertOpenNoemaAsks,
  type NoemaAskActions,
} from "@/components/shell/editor/noema-ask-extension"
import {
  AiEditHighlight,
  flashAiEditHighlight,
} from "@/components/shell/editor/ai-edit-highlight"
import { NoteDocument } from "@/components/shell/editor/noema-ask-node"
import { NoteVersionHistory } from "@/components/shell/note-version-history"
import { BlockGutter } from "@/components/shell/editor/block-gutter"
import { SlashCommand } from "@/components/shell/editor/slash-command-extension"
import { NotePropertiesPanel } from "@/components/shell/note-properties-panel"
import { postNoteAsk } from "@/lib/post-note-ask"

import "./note-editor.css"

export type NoteSaveStatus = "saving" | "saved"

type NoteEditorProps = {
  noteId: Id<"notes">
  className?: string
  onSaveStatusChange?: (status: NoteSaveStatus) => void
  registerTabController?: (
    tabId: string,
    controller: DraftTabController | null,
  ) => void
  initialUserEditedTitle?: boolean
  initialAiTitleAttempted?: boolean
}

const SAVE_DEBOUNCE_MS = 500

function openAskInserts(
  asks:
    | Array<{
        _id: string
        status: string
        anchorSnippet?: string
        requestText?: string
      }>
    | undefined,
) {
  return (asks ?? [])
    .filter((ask) => ask.status === "pending" || ask.status === "proposed")
    .map((ask) => {
      const request = ask.requestText?.trim() ?? ""
      return {
        proposalId: ask._id,
        anchorSnippet: ask.anchorSnippet,
        lineText: request ? `@noema ${request}` : "",
      }
    })
}

function editorScrollViewport(editor: Editor): HTMLElement | null {
  const viewport = editor.view.dom.closest("[data-slot='scroll-area-viewport']")
  return viewport instanceof HTMLElement ? viewport : null
}

function rememberEditorPlace(editor: Editor) {
  const viewport = editorScrollViewport(editor)
  return {
    from: editor.state.selection.from,
    to: editor.state.selection.to,
    scrollTop: viewport?.scrollTop ?? null,
    viewport,
  }
}

function restoreEditorPlace(
  editor: Editor,
  place: ReturnType<typeof rememberEditorPlace>,
) {
  const doc = editor.state.doc
  const clamp = (pos: number) => Math.max(0, Math.min(pos, doc.content.size))
  try {
    const selection = TextSelection.between(
      doc.resolve(clamp(place.from)),
      doc.resolve(clamp(place.to)),
    )
    editor.view.dispatch(
      editor.state.tr.setSelection(selection).setMeta("preventUpdate", true),
    )
  } catch {
    // The rebuilt note has no caret at the previous position.
  }
  if (!place.viewport || place.scrollTop === null) return
  const viewport = place.viewport
  const top = place.scrollTop
  viewport.scrollTop = top
  requestAnimationFrame(() => {
    viewport.scrollTop = top
  })
}

function NoteEditorSkeleton() {
  return (
    <div
      className={cn(
        "note-editor-article note-block-lane space-y-4 pb-5 pt-7",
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
  registerTabController?: (
    tabId: string,
    controller: DraftTabController | null,
  ) => void
  initialUserEditedTitle?: boolean
  initialAiTitleAttempted?: boolean
}

function NoteEditorContent({
  note,
  noteId,
  onSaveStatusChange,
  registerTabController,
  initialUserEditedTitle = false,
  initialAiTitleAttempted = false,
}: NoteEditorContentProps) {
  const { isAuthenticated } = useConvexAuth()
  const { getToken } = useAuth()
  const updateNote = useMutation(api.notes.update)
  const applyFromClient = useMutation(api.aiEdits.applyFromClient)
  const applyEditOnServer = useMutation(api.aiEdits.applyOnServer)
  const failAiEdit = useMutation(api.aiEdits.fail)
  const beginNoteAsk = useMutation(api.noteEditProposals.beginNoteAsk)
  const failNoteAsk = useMutation(api.noteEditProposals.fail)
  const dismissNoteAsk = useMutation(api.noteEditProposals.dismiss)
  const openAsks = useQuery(api.noteEditProposals.listOpenByNote, { noteId })
  const openAsksRef = useRef(openAsks)
  openAsksRef.current = openAsks
  const askIdsRef = useRef<Set<string>>(new Set())
  const dismissNoteAskRef = useRef(dismissNoteAsk)
  dismissNoteAskRef.current = dismissNoteAsk
  const askActionsRef = useRef<NoemaAskActions | null>(null)
  const flushSaveRef = useRef<() => Promise<void>>(async () => {})
  askActionsRef.current = {
    begin: async ({ requestText, anchorSnippet }) => {
      await flushSaveRef.current()
      return await beginNoteAsk({ noteId, requestText, anchorSnippet })
    },
    fail: async (proposalId) => {
      await failNoteAsk({ proposalId: proposalId as Id<"noteEditProposals"> })
    },
    post: async (proposalId) => {
      const token = await getToken({ template: "convex" })
      if (!token) {
        await failNoteAsk({ proposalId: proposalId as Id<"noteEditProposals"> })
        toast.error("Couldn't ask Noema")
        return
      }
      const posted = await postNoteAsk({ proposalId, token })
      if (!posted.ok) {
        await failNoteAsk({ proposalId: proposalId as Id<"noteEditProposals"> })
        toast.error(posted.error)
      }
    },
    onError: (error) => {
      toastConvexError("Couldn't ask Noema", error)
    },
  }
  const userEditedTitleRef = useRef(
    initialUserEditedTitle || note.title.trim().length > 0,
  )
  const aiTitleAttemptedRef = useRef(initialAiTitleAttempted)

  const [title, setTitle] = useState(note.title)
  const savedSnapshot = useRef({ title: note.title, body: note.body })
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncedFromServerNoteId = useRef<Id<"notes"> | null>(null)
  const lastSeenServerBodyRef = useRef<string | null>(null)
  const titleRef = useRef(title)
  const editorRef = useRef<Editor | null>(null)
  const latestBodyMarkdownRef = useRef(note.body)
  const applyingAiRef = useRef(false)
  const pendingHighlightRef = useRef<AiEditSpan[] | null>(null)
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
        StarterKit.configure({ document: false }),
        NoteDocument,
        Markdown,
        AiEditHighlight,
        SlashCommand,
        createNoemaAskExtension(askActionsRef),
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
    const instance = editorRef.current
    if (instance && !instance.isDestroyed) {
      const markdown = instance.getMarkdown()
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
        void maybeSuggestAiTitle({
          title: nextTitle,
          body: nextBody,
          userEditedTitle: userEditedTitleRef.current,
          aiTitleAttempted: aiTitleAttemptedRef.current,
          noteId: targetNoteId,
          getToken: () => getToken({ template: "convex" }),
          markAiAttempted: () => {
            aiTitleAttemptedRef.current = true
          },
          applyTitle: async (generatedTitle) => {
            if (userEditedTitleRef.current || titleRef.current.trim()) return
            setTitle(generatedTitle)
            titleRef.current = generatedTitle
            savedSnapshot.current = {
              title: generatedTitle,
              body: nextBody,
            }
            await updateNote({
              noteId: targetNoteId,
              title: generatedTitle,
              body: nextBody,
            })
          },
        })
      } catch (error) {
        savedSnapshot.current = { title: savedTitle, body: savedBody }
        reportSaveStatus("saving")
        toastConvexError("Couldn't save note", error)
      }
    },
    [getToken, isAuthenticated, readBodyMarkdown, reportSaveStatus, updateNote],
  )

  const persistTailRef = useRef<Promise<void>>(Promise.resolve())
  const persistDraftRef = useRef(persistDraft)
  persistDraftRef.current = persistDraft

  const enqueueDraft = useCallback((targetNoteId: Id<"notes">) => {
    const run = persistTailRef.current
      .catch(() => undefined)
      .then(() => persistDraftRef.current(targetNoteId))
    persistTailRef.current = run
    return run
  }, [])

  const flushSave = useCallback(async () => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current)
      debounceTimer.current = null
    }
    await enqueueDraft(noteId)
  }, [enqueueDraft, noteId])
  flushSaveRef.current = flushSave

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

    const adoptBody = (body: string) => {
      const place = rememberEditorPlace(editor)
      editor.commands.setContent(body, {
        contentType: "markdown",
        emitUpdate: false,
      })
      const asks = openAsksRef.current
      if (asks) {
        reinsertOpenNoemaAsks(editor, openAskInserts(asks))
      }
      restoreEditorPlace(editor, place)
      askIdsRef.current = collectNoemaAskIds(editor)
      const markdown = editor.getMarkdown()
      savedSnapshot.current = {
        title: savedSnapshot.current.title,
        body: markdown,
      }
      latestBodyMarkdownRef.current = markdown
      lastSeenServerBodyRef.current = body
      setWordCount(countWords(markdown))
      const pending = pendingHighlightRef.current
      if (pending) {
        pendingHighlightRef.current = null
        flashAiEditHighlight(editor, rangesForMarkdown(editor, pending))
      }
    }

    if (syncedFromServerNoteId.current !== noteId) {
      adoptBody(note.body)
      savedSnapshot.current = {
        title: note.title,
        body: savedSnapshot.current.body,
      }
      setTitle(note.title)
      syncedFromServerNoteId.current = noteId
      setLastEditedAt(note.updatedAt)
      reportSaveStatus("saved")
      return
    }

    const sync = serverBodySync({
      live: editor.getMarkdown(),
      snapshot: savedSnapshot.current.body,
      serverBody: note.body,
      lastSeen: lastSeenServerBodyRef.current,
    })
    if (sync === "ignore") return
    if (sync === "echo") {
      lastSeenServerBodyRef.current = note.body
      return
    }

    adoptBody(note.body)
    setLastEditedAt(note.updatedAt)
  }, [editor, note, noteId, reportSaveStatus])

  useEffect(() => {
    askIdsRef.current = new Set()
  }, [noteId])

  useEffect(() => {
    if (!editor || openAsks === undefined) return
    if (syncedFromServerNoteId.current !== noteId) return
    if (editor.getMarkdown() !== savedSnapshot.current.body) return
    reinsertOpenNoemaAsks(editor, openAskInserts(openAsks))
    askIdsRef.current = collectNoemaAskIds(editor)
  }, [editor, noteId, openAsks])

  useEffect(() => {
    if (!editor) return

    const onEditorUpdate = ({
      transaction,
    }: {
      transaction: { getMeta: (key: string) => unknown }
    }) => {
      const nextIds = collectNoemaAskIds(editor)
      if (!transaction.getMeta("noemaAsk") && !applyingAiRef.current) {
        for (const id of askIdsRef.current) {
          if (!nextIds.has(id)) {
            void dismissNoteAskRef.current({
              proposalId: id as Id<"noteEditProposals">,
            })
          }
        }
        scheduleSaveRef.current?.()
      }
      askIdsRef.current = nextIds
      latestBodyMarkdownRef.current = editor.getMarkdown()
      setWordCount(countWords(latestBodyMarkdownRef.current))
    }

    editor.on("update", onEditorUpdate)
    return () => {
      editor.off("update", onEditorUpdate)
    }
  }, [editor])

  const showAiChanges = useCallback((edits: AiEditSpan[]) => {
    const instance = editorRef.current
    if (!instance || instance.isDestroyed) {
      pendingHighlightRef.current = edits
      return
    }
    flashAiEditHighlight(instance, rangesForMarkdown(instance, edits))
  }, [])

  const applyIncomingAiEdit = useCallback(
    async (edit: { editId: string; edits: AiEditSpan[] }) => {
      const instance = editorRef.current
      if (!instance || instance.isDestroyed) {
        const applied = await applyEditOnServer({
          editId: edit.editId as Id<"aiEdits">,
        })
        if (applied.status === "failed") {
          toast.error("Couldn't edit the note")
        }
        return
      }
      const dirty = readBodyMarkdown() !== savedSnapshot.current.body
      applyingAiRef.current = true
      try {
        await flushSave()
        const spliced = spliceAiEdits(instance, edit.edits)
        if (!spliced.ok) {
          if (dirty) {
            toast.error("AI edit couldn't apply while you were typing")
            await failAiEdit({
              editId: edit.editId as Id<"aiEdits">,
              error: spliced.error,
            })
            return
          }
          const applied = await applyEditOnServer({
            editId: edit.editId as Id<"aiEdits">,
          })
          if (applied.status === "applied") {
            pendingHighlightRef.current = edit.edits
          } else if (applied.status === "failed") {
            toast.error("Couldn't edit the note")
          }
          return
        }
        if (debounceTimer.current) {
          clearTimeout(debounceTimer.current)
          debounceTimer.current = null
        }
        const body = readBodyMarkdown()
        let applied: { status: string }
        try {
          applied = await applyFromClient({
            editId: edit.editId as Id<"aiEdits">,
            body,
          })
        } catch (error) {
          instance.commands.undo()
          throw error
        }
        if (applied.status !== "applied") {
          instance.commands.undo()
          return
        }
        savedSnapshot.current = {
          title: titleRef.current,
          body,
        }
        latestBodyMarkdownRef.current = body
        lastSeenServerBodyRef.current = body
        flashAiEditHighlight(instance, spliced.ranges)
      } finally {
        applyingAiRef.current = false
      }
    },
    [
      applyEditOnServer,
      applyFromClient,
      failAiEdit,
      flushSave,
      readBodyMarkdown,
    ],
  )

  const editorApiRef = useRef<OpenNoteEditor>({
    flush: async () => {},
    applyAiEdit: async () => {},
    showChanges: () => {},
  })
  editorApiRef.current = {
    flush: () => flushSave(),
    applyAiEdit: (edit) => applyIncomingAiEdit(edit),
    showChanges: (edits) => showAiChanges(edits),
  }
  if (editor) {
    registerOpenNoteEditor(noteId, editorApiRef.current)
    const queued = takeAiEditHighlight(noteId)
    if (queued) pendingHighlightRef.current = queued
  }

  useEffect(() => {
    return () => registerOpenNoteEditor(noteId, null)
  }, [noteId])

  useEffect(() => {
    if (!registerTabController) return
    const controller: DraftTabController = {
      flush: async () => {
        await flushSave()
      },
      getSnapshot: () => ({
        title: titleRef.current,
        body: readBodyMarkdown(),
        userEditedTitle: userEditedTitleRef.current,
        aiTitleAttempted: aiTitleAttemptedRef.current,
        promotedNoteId: noteId,
      }),
    }
    registerTabController(noteId, controller)
    return () => registerTabController(noteId, null)
  }, [flushSave, noteId, readBodyMarkdown, registerTabController])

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
      void enqueueDraft(noteIdAtMount)
    }
  }, [enqueueDraft, noteId, readBodyMarkdown])

  const historyNoteId = useSyncExternalStore(
    subscribeNoteHistory,
    noteHistoryNoteId,
    () => null,
  )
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
          "note-editor-article note-block-lane flex min-h-full flex-col pb-5 pt-7",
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
            userEditedTitleRef.current = true
          } else {
            userEditedTitleRef.current = false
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
        <button
          type="button"
          className="ml-2 underline-offset-2 hover:underline"
          onClick={() => requestNoteHistory(noteId)}
        >
          History
        </button>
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
      {historyNoteId === noteId ? <NoteVersionHistory noteId={noteId} /> : null}
      <NotePropertiesPanel note={note} noteId={noteId} />
      <div
        className="note-editor-surface mt-5"
        onMouseDown={handleEditorSurfaceMouseDown}
      >
        <BlockGutter editor={editor} />
        <EditorContent editor={editor} className="note-editor-content" />
      </div>
    </article>
  )
}

export function NoteEditor({
  noteId,
  className,
  onSaveStatusChange,
  registerTabController,
  initialUserEditedTitle,
  initialAiTitleAttempted,
}: NoteEditorProps) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth()
  const note = useQuery(api.notes.get, isAuthenticated ? { noteId } : "skip")

  const scrollClassName = cn(
    "note-editor-scroll h-full min-h-0 flex-1",
    className,
  )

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
        registerTabController={registerTabController}
        initialUserEditedTitle={initialUserEditedTitle}
        initialAiTitleAttempted={initialAiTitleAttempted}
      />
    </ScrollArea>
  )
}
