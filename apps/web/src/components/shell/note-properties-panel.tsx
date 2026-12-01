import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import {
  NOTE_STATUSES,
  type NoteStatus,
  normalizeNoteTags,
  normalizeNoteType,
} from "@convex/lib/note_properties"
import { useMutation } from "convex/react"
import { ChevronRight, X } from "lucide-react"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"

import { Badge } from "@workspace/ui/components/badge"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { Input } from "@workspace/ui/components/input"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

const STATUS_NONE = "__none__" as const

const STATUS_LABELS: Record<NoteStatus, string> = {
  draft: "Draft",
  active: "Active",
  blocked: "Blocked",
  done: "Done",
  archived: "Archived",
}

function formatTimestamp(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms))
}

function PropertyRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-start gap-x-3 gap-y-1 text-xs">
      <span className="pt-2 text-muted-foreground">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

type NotePropertiesPanelProps = {
  note: Doc<"notes">
  noteId: Id<"notes">
}

export function NotePropertiesPanel({ note, noteId }: NotePropertiesPanelProps) {
  const updateNote = useMutation(api.notes.update)
  const [typeDraft, setTypeDraft] = useState(note.type ?? "")
  const [tagInput, setTagInput] = useState("")
  const typeFocusedRef = useRef(false)
  const savingRef = useRef(false)

  const hasAnyProperty = Boolean(
    note.type || note.status || (note.tags && note.tags.length > 0),
  )

  useEffect(() => {
    if (!typeFocusedRef.current) {
      setTypeDraft(note.type ?? "")
    }
  }, [note.type, noteId])

  useEffect(() => {
    setTagInput("")
  }, [noteId])

  const runPropertyUpdate = useCallback(
    async (
      args: Pick<
        Parameters<typeof updateNote>[0],
        "type" | "status" | "tags"
      >,
    ) => {
      if (savingRef.current) return
      savingRef.current = true
      try {
        await updateNote({ noteId, ...args })
      } catch (error) {
        toastConvexError("Couldn't save properties", error)
      } finally {
        savingRef.current = false
      }
    },
    [noteId, updateNote],
  )

  const saveType = useCallback(async () => {
    const raw = typeDraft.trim()
    const normalized = raw === "" ? undefined : normalizeNoteType(raw)
    const current = note.type
    if ((normalized ?? undefined) === (current ?? undefined)) {
      setTypeDraft(current ?? "")
      return
    }
    await runPropertyUpdate({
      type: raw === "" ? null : raw,
    })
  }, [note.type, runPropertyUpdate, typeDraft])

  const saveStatus = useCallback(
    async (value: string) => {
      const nextStatus =
        value === STATUS_NONE ? null : (value as NoteStatus)
      if ((nextStatus ?? undefined) === (note.status ?? undefined)) {
        return
      }
      await runPropertyUpdate({ status: nextStatus })
    },
    [note.status, runPropertyUpdate],
  )

  const addTagFromInput = useCallback(async () => {
    const raw = tagInput.trim()
    if (!raw) return
    const merged = normalizeNoteTags([...(note.tags ?? []), raw])
    const prev = note.tags ?? []
    if (
      merged.length === prev.length &&
      merged.every((tag, index) => tag === prev[index])
    ) {
      setTagInput("")
      return
    }
    setTagInput("")
    await runPropertyUpdate({ tags: merged })
  }, [note.tags, runPropertyUpdate, tagInput])

  const removeTag = useCallback(
    async (tag: string) => {
      const next = (note.tags ?? []).filter((t) => t !== tag)
      await runPropertyUpdate({ tags: next })
    },
    [note.tags, runPropertyUpdate],
  )

  const selectValue = note.status ?? STATUS_NONE

  return (
    <Collapsible
      key={noteId}
      defaultOpen={hasAnyProperty}
      className="mt-3 shrink-0"
    >
      <CollapsibleTrigger
        className={cn(
          "flex w-full items-center gap-1 text-left text-xs font-medium text-muted-foreground",
          "hover:text-foreground",
          "[&[data-panel-open]_svg.chevron]:rotate-90",
        )}
      >
        <ChevronRight className="chevron size-3.5 shrink-0 transition-transform" />
        Properties
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="mt-2 space-y-2 rounded-md border bg-muted/20 px-3 py-2.5">
          <PropertyRow label="Type">
            <Input
              value={typeDraft}
              onChange={(event) => setTypeDraft(event.target.value)}
              onFocus={() => {
                typeFocusedRef.current = true
              }}
              onBlur={() => {
                typeFocusedRef.current = false
                void saveType()
              }}
              placeholder="schema/edges"
              className="h-8 rounded-lg text-xs"
              aria-label="Note type"
            />
            <p className="mt-1 text-[11px] text-muted-foreground">
              Optional. Leading @ is optional.
            </p>
          </PropertyRow>

          <PropertyRow label="Status">
            <select
              value={selectValue}
              onChange={(event) => void saveStatus(event.target.value)}
              className={cn(
                "h-8 w-full rounded-lg border border-transparent bg-input/50 px-2.5 text-xs text-foreground",
                "outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
              )}
              aria-label="Note status"
            >
              <option value={STATUS_NONE}>None</option>
              {NOTE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </PropertyRow>

          <PropertyRow label="Tags">
            <div className="space-y-2">
              {note.tags && note.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {note.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="h-6 gap-0.5 py-0 pl-2 pr-1 text-xs font-normal"
                    >
                      {tag}
                      <button
                        type="button"
                        className="rounded-sm p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => void removeTag(tag)}
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : null}
              <Input
                value={tagInput}
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                    void addTagFromInput()
                  }
                }}
                onBlur={() => void addTagFromInput()}
                placeholder="Add tag"
                className="h-8 rounded-lg text-xs"
                aria-label="Add tag"
              />
            </div>
          </PropertyRow>

          <PropertyRow label="Created">
            <span className="block pt-2 text-xs text-foreground">
              {formatTimestamp(note._creationTime)}
            </span>
          </PropertyRow>

          <PropertyRow label="Updated">
            <span className="block pt-2 text-xs text-foreground">
              {formatTimestamp(note.updatedAt)}
            </span>
          </PropertyRow>
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}