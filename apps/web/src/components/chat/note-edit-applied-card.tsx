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
  flushOpenNoteEditor,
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
        "rounded-lg border border-ai-accent/30 bg-ai-subtle px-2.5 py-2 text-ai-accent",
        compact ? "text-xs" : "text-[13px]",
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
        "rounded-lg border border-ai-accent/30 bg-ai-subtle px-2.5 py-2 text-ai-accent",
        compact ? "text-xs" : "text-[13px]",
      )}
    >
      Couldn&apos;t edit the note{detail ? `: ${detail}` : "."}
    </p>
  )
}

export function useApplyPendingAiEdit(editId: Id<"aiEdits"> | null) {
  const edit = useQuery(api.aiEdits.get, editId ? { editId } : "skip")
  const applyOnServer = useMutation(api.aiEdits.applyOnServer)
  const undo = useMutation(api.aiEdits.undo)

  useEffect(() => {
    if (!edit || edit.status !== "pending") return
    if (!claimAiEdit(edit._id)) return
    const open = getOpenNoteEditor(edit.noteId)
    const apply = open
      ? open.applyAiEdit({ editId: edit._id, edits: edit.edits })
      : flushOpenNoteEditor(edit.noteId).then(() =>
          applyOnServer({ editId: edit._id }),
        )
    void apply
      .then((result) => {
        if (result.status === "failed") {
          toast.error("Couldn’t apply the edit. Check the note and try again.")
        } else if (result.status === "applied" && edit.origin === "inline") {
          toast.success("Edited note", {
            action: {
              label: "Undo",
              onClick: async () => {
                try {
                  await flushOpenNoteEditor(edit.noteId)
                  const undone = await undo({ editId: edit._id })
                  if (undone.status === "conflict")
                    toast.error("The note changed after this edit.")
                } catch (error) {
                  toastConvexError("Couldn't undo the edit", error)
                }
              },
            },
          })
        }
      })
      .catch((error) => {
        toastConvexError("Couldn't edit the note", error)
      })
  }, [applyOnServer, edit, undo])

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
          compact ? "text-xs" : "text-[13px]",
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
    return (
      <NoteEditAppliedFailed
        compact={compact}
        detail={
          edit.error === "stale" ? "The note changed. Try again." : edit.error
        }
      />
    )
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
      await flushOpenNoteEditor(edit.noteId)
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
        "space-y-2 rounded-lg border bg-foreground/[0.025] px-3 py-2.5 text-foreground",
        compact ? "text-xs" : "text-[13px]",
      )}
    >
      <p className="font-medium text-foreground">
        {edit.status === "undone" ? "Edit undone" : "Edited note"}
      </p>
      <p className="leading-relaxed text-foreground">{title}</p>
      {edit.reason ? (
        <p className="leading-relaxed text-foreground/90">{edit.reason}</p>
      ) : null}
      <p className="font-mono text-ai-accent">
        +{counts.added} −{counts.removed}
      </p>
      {conflict ? (
        <p className="text-ai-accent">
          The note changed after this edit.{" "}
          <button
            type="button"
            className="underline underline-offset-2"
            onClick={() =>
              requestNoteHistory(
                edit.noteId,
                edit.postVersionId ?? edit.preVersionId,
              )
            }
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
            View changes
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
