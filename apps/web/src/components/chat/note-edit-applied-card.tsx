import { api } from "@convex/_generated/api"
import type { Id } from "@convex/_generated/dataModel"
import { useMutation, useQuery } from "convex/react"
import { useEffect, useState } from "react"

import { Button } from "@workspace/ui/components/button"
import { toast } from "@workspace/ui/components/sonner"
import { cn } from "@workspace/ui/lib/utils"

import { editLineCounts } from "@/lib/ai-edit"
import {
  claimAiEdit,
  getOpenNoteEditor,
  queueAiEditHighlight,
} from "@/lib/open-note-editor"
import { requestNoteHistory, requestOpenNote } from "@/lib/open-note-focus"
import { toastConvexError } from "@/lib/toast-convex-error"

type NoteEditAppliedCardProps = {
  editId: Id<"aiEdits">
  compact?: boolean
}

export function NoteEditAppliedPending({
  compact = false,
}: {
  compact?: boolean
}) {
  return (
    <p
      className={cn(
        "rounded-lg border border-violet-300/70 bg-violet-50/80 px-2.5 py-2 text-violet-800 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200",
        compact ? "text-[11px]" : "text-xs",
      )}
    >
      Editing note…
    </p>
  )
}

export function NoteEditAppliedFailed({
  compact = false,
  detail,
}: {
  compact?: boolean
  detail?: string
}) {
  return (
    <p
      className={cn(
        "rounded-lg border border-violet-300/70 bg-violet-50/80 px-2.5 py-2 text-violet-800 dark:border-violet-400/30 dark:bg-violet-400/10 dark:text-violet-200",
        compact ? "text-[11px]" : "text-xs",
      )}
    >
      Couldn&apos;t edit the note{detail ? `: ${detail}` : "."}
    </p>
  )
}

export function useApplyPendingAiEdit(editId: Id<"aiEdits"> | null) {
  const edit = useQuery(api.aiEdits.get, editId ? { editId } : "skip")
  const applyOnServer = useMutation(api.aiEdits.applyOnServer)

  useEffect(() => {
    if (!edit || edit.status !== "pending") return
    if (!claimAiEdit(edit._id)) return
    const open = getOpenNoteEditor(edit.noteId)
    if (open) {
      void open
        .applyAiEdit({ editId: edit._id, edits: edit.edits })
        .catch((error) => {
          toastConvexError("Couldn't edit the note", error)
        })
      return
    }
    void applyOnServer({ editId: edit._id })
      .then((result) => {
        if (result.status === "failed") {
          toast.error("Couldn't edit the note")
        }
      })
      .catch((error) => {
        toastConvexError("Couldn't edit the note", error)
      })
  }, [applyOnServer, edit])

  return edit
}

export function NoteEditAppliedCard({
  editId,
  compact = false,
}: NoteEditAppliedCardProps) {
  const edit = useApplyPendingAiEdit(editId)
  const note = useQuery(api.notes.get, edit ? { noteId: edit.noteId } : "skip")
  const undoEdit = useMutation(api.aiEdits.undo)
  const [undoing, setUndoing] = useState(false)
  const [conflict, setConflict] = useState(false)

  if (edit === undefined) {
    return <NoteEditAppliedPending compact={compact} />
  }
  if (edit === null) {
    return (
      <p
        className={cn(
          "text-muted-foreground",
          compact ? "text-[11px]" : "text-xs",
        )}
      >
        This edit isn&apos;t available.
      </p>
    )
  }
  if (edit.status === "pending") {
    return <NoteEditAppliedPending compact={compact} />
  }
  if (edit.status === "failed") {
    return <NoteEditAppliedFailed compact={compact} detail={edit.error} />
  }

  const counts = editLineCounts(edit.edits)
  const title = note?.title.trim() || "Untitled"
  const showActions = edit.status === "applied"

  const onShowChanges = () => {
    requestOpenNote(edit.noteId)
    const open = getOpenNoteEditor(edit.noteId)
    if (open) {
      open.showChanges(edit.edits)
      return
    }
    queueAiEditHighlight(edit.noteId, edit.edits)
  }

  const onUndo = async () => {
    if (!showActions || undoing) return
    setUndoing(true)
    try {
      const result = await undoEdit({ editId: edit._id })
      setConflict(result.status === "conflict")
    } catch (error) {
      toastConvexError("Couldn't undo the edit", error)
    } finally {
      setUndoing(false)
    }
  }

  return (
    <section
      aria-label="Edited note"
      className={cn(
        "space-y-2 rounded-lg border border-violet-300/70 bg-violet-50/80 px-2.5 py-2 text-foreground dark:border-violet-400/30 dark:bg-violet-400/10",
        compact ? "text-[11px]" : "text-xs",
      )}
    >
      <p className="font-medium text-violet-950 dark:text-violet-50">
        {edit.status === "undone" ? "Edit undone" : "Edited note"}
      </p>
      <p className="leading-relaxed text-violet-950 dark:text-violet-50">
        {title}
      </p>
      {edit.reason ? (
        <p className="leading-relaxed text-violet-950/90 dark:text-violet-50/90">
          {edit.reason}
        </p>
      ) : null}
      <p className="font-mono text-violet-800 dark:text-violet-200">
        +{counts.added} −{counts.removed}
      </p>
      {conflict ? (
        <p className="text-violet-800 dark:text-violet-200">
          The note changed after this edit.{" "}
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() => requestNoteHistory(edit.noteId)}
          >
            Open version history
          </button>
        </p>
      ) : null}
      {showActions ? (
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={onShowChanges}
          >
            Show changes
          </Button>
          <Button
            type="button"
            size="xs"
            variant="ghost"
            disabled={undoing}
            onClick={() => void onUndo()}
          >
            Undo
          </Button>
        </div>
      ) : null}
    </section>
  )
}
