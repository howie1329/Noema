import { LearningControl, MemoryActivity } from "./memory-activity"
import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useMutation, useQuery } from "convex/react"
import { createContext, useContext, useEffect, useRef, useState } from "react"
import { Markdown } from "@tiptap/markdown"
import { EditorContent, useEditor } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Placeholder from "@tiptap/extension-placeholder"
import { Button } from "@workspace/ui/components/button"
import { Switch } from "@workspace/ui/components/switch"
import { countWords } from "@/lib/note-meta"
import { toastConvexError } from "@/lib/toast-convex-error"
import { NoteEditorSkeleton, NotePage } from "./note-page-chrome"
import { SelectionToolbar } from "./editor/selection-toolbar"

type Scope = Id<"projects"> | null
export const MemoryContext = createContext<(projectId: Scope) => void>(() => {})
export function memoryTitle(id: string, projects: Record<string, string>) {
  const folder = id.slice("memory:".length)
  return folder ? (projects[folder] || "Folder") + " Memory" : "Personal Memory"
}

export function MemoryReceipt({
  changeId,
  projectId,
  action,
}: {
  changeId: Id<"memoryChanges">
  projectId: Scope
  action: string
}) {
  const open = useContext(MemoryContext)
  const undo = useMutation(api.memory.undo)
  const state = useQuery(api.memory.changeStatus, { changeId })
  const [status, setStatus] = useState("")
  return (
    <div className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
      <span role="status">
        {status ||
          (state === "undone" && "Undone") ||
          (action === "forget" ? "Removed from " : "Updated ") +
            (projectId ? "folder" : "personal") +
            " memory"}
      </span>
      <Button variant="ghost" size="sm" onClick={() => open(projectId)}>
        View
      </Button>
      {!status && state === "active" && (
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            setStatus("Undoing…")
            try {
              const result = await undo({ changeId })
              setStatus(
                result === "conflict"
                  ? "Memory changed or undo expired"
                  : "Undone"
              )
            } catch (error) {
              setStatus("")
              toastConvexError("Couldn’t undo memory change", error)
            }
          }}
        >
          Undo
        </Button>
      )}
    </div>
  )
}

type Snapshot = { body: string; revision: number }
export function MemoryPage({
  id,
  title,
  dirty,
}: {
  id: string
  title: string
  dirty: Set<string>
}) {
  const projectId = (id.slice("memory:".length) || null) as Scope
  const current = useQuery(api.memory.get, { projectId })
  const user = useQuery(api.users.current)
  const enable = useMutation(api.memory.setEnabled)
  const save = useMutation(api.memory.save)
  const [draft, setDraft] = useState<Snapshot | null>(null)
  const [failure, setFailure] = useState<"error" | "conflict" | null>(null)
  const [saving, setSaving] = useState(false)
  const base = useRef(0)
  const editor = useEditor({
    immediatelyRender: false,
    content: draft?.body ?? current?.body ?? "",
    contentType: "markdown",
    extensions: [
      StarterKit.configure({ trailingNode: false }),
      Markdown,
      Placeholder.configure({
        placeholder: projectId
          ? "What should Noema remember about this folder?"
          : "What should Noema remember about you?",
      }),
    ],
    editorProps: {
      attributes: {
        class: "note-tiptap-editor note-body w-full",
        "aria-label": "Memory body",
      },
    },
    onUpdate: ({ editor: instance }) => {
      dirty.add(id)
      setDraft({
        body: instance.isEmpty ? "" : instance.getMarkdown(),
        revision: base.current,
      })
    },
  })
  useEffect(() => {
    if (!editor || !current || draft || current.revision < base.current) return
    if (current.revision !== base.current) {
      editor.commands.setContent(current.body, {
        contentType: "markdown",
        emitUpdate: false,
      })
      base.current = current.revision
    }
  }, [editor, current, draft])
  useEffect(() => {
    if (!draft || saving || failure || !current) return
    const timer = setTimeout(async () => {
      setSaving(true)
      try {
        const result = await save({ ...draft, projectId })
        if (result === "conflict") {
          setFailure("conflict")
          return
        }
        base.current = result === "unchanged" ? draft.revision : result.revision
        setDraft((latest) =>
          latest === draft
            ? null
            : latest && { ...latest, revision: base.current }
        )
      } catch {
        setFailure("error")
      } finally {
        setSaving(false)
      }
    }, 500)
    return () => clearTimeout(timer)
  }, [current, draft, saving, failure, projectId, save])
  useEffect(() => {
    if (!draft) {
      dirty.delete(id)
      return
    }
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [draft, dirty, id])
  if (!editor || current === undefined) return <NoteEditorSkeleton />
  if (!current && !draft)
    return (
      <p className="p-6 text-sm">Restore this folder to access its memory.</p>
    )
  const conflict = failure === "conflict" || !current
  return (
    <NotePage
      editor={editor}
      wordCount={countWords(draft?.body ?? current?.body ?? "")}
      status={
        conflict
          ? "conflict"
          : failure === "error"
            ? "error"
            : draft
              ? "saving"
              : "saved"
      }
      onRetry={() => setFailure(null)}
    >
      <h1 className="note-title wrap-anywhere">{title}</h1>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {projectId ? "Only in this folder" : "Across all workspaces"} ·
          Changes kept for 30 days
        </span>
        {!projectId && user && (
          <label className="flex items-center gap-2">
            Use memory
            <Switch
              checked={user.useMemory !== false}
              onCheckedChange={(enabled) =>
                void enable({ enabled }).catch((error) =>
                  toastConvexError("Couldn’t change memory setting", error)
                )
              }
            />
          </label>
        )}
      </div>
      {!projectId && user && (
        <LearningControl
          enabled={user.useMemory !== false}
          learning={user.learnAutomatically !== false}
        />
      )}
      <MemoryActivity projectId={projectId} busy={!!draft || conflict} />
      {user?.useMemory === false && (
        <p className="mb-4 text-sm text-muted-foreground">
          Memory is off for chats and inline Ask. You can still edit it.
        </p>
      )}
      {conflict && (
        <div
          role="alert"
          data-save-error=""
          className="mb-4 rounded-lg border p-3 text-sm"
        >
          {current ? (
            <>
              Memory changed elsewhere. Compare the saved text with your draft
              below before saving.
              <pre className="my-2 max-h-40 overflow-auto whitespace-pre-wrap">
                {current.body || "(Empty)"}
              </pre>
              <Button
                size="sm"
                onClick={() => {
                  base.current = current.revision
                  setDraft({
                    body: editor.getMarkdown(),
                    revision: current.revision,
                  })
                  setFailure(null)
                }}
              >
                Save my version
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(null)
                  setFailure(null)
                }}
              >
                Load saved version
              </Button>
            </>
          ) : (
            "Restore the folder to save this draft."
          )}
        </div>
      )}
      <div className="note-editor-surface" data-unsent={draft ? "" : undefined}>
        <SelectionToolbar editor={editor} />
        <EditorContent editor={editor} className="note-editor-content" />
      </div>
    </NotePage>
  )
}
