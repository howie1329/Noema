import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import {
  NOTE_STATUSES,
  type NoteStatus,
  normalizeNoteTags,
  normalizeNoteType,
} from "@convex/lib/note_properties"
import { useMutation } from "convex/react"
import { ChevronRight, Plus, X } from "lucide-react"
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@workspace/ui/components/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import { Separator } from "@workspace/ui/components/separator"
import { ProjectSelect } from "@/components/shell/project-select"
import { useWorkspaceProjects } from "@/hooks/use-workspace-projects"
import { notePropertySummary } from "@/lib/note-property-summary"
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

/** Operate chrome: h-8, rounded-md, text-xs — matches DESIGN.md shell density. */
const CONTROL = "h-8 rounded-md text-xs shadow-none"

function formatTimestamp(ms: number) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(ms))
}

function PropertyRow({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-[6.5rem_1fr] items-start gap-x-3 gap-y-1 font-sans text-xs">
      <label
        htmlFor={htmlFor}
        className="pt-2 text-muted-foreground"
      >
        {label}
      </label>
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
  const { projects, projectNameById } = useWorkspaceProjects()
  const [typeDraft, setTypeDraft] = useState(note.type ?? "")
  const [tagInput, setTagInput] = useState("")
  const typeFocusedRef = useRef(false)
  const savingRef = useRef(false)
  const typeId = useId()
  const tagId = useId()
  const statusId = useId()

  const projectId = useId()

  const summary = notePropertySummary({
    projectName: note.projectId ? projectNameById[note.projectId] : null,
    type: note.type,
    status: note.status,
    tags: note.tags,
  })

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
        "type" | "status" | "tags" | "projectId"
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
    async (value: string | null) => {
      if (!value) return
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
      defaultOpen={false}
      className="mt-8 shrink-0 font-sans"
    >
      <CollapsibleTrigger
        className={cn(
          "flex w-full min-w-0 items-center gap-1 text-left text-xs font-medium text-muted-foreground",
          "hover:text-foreground",
          "[&[data-panel-open]_svg.chevron]:rotate-90",
          "[&[data-panel-open]_.property-summary]:hidden",
        )}
      >
        <ChevronRight className="chevron size-3.5 shrink-0 transition-transform" />
        <span className="shrink-0">Properties</span>
        {summary ? (
          <span className="property-summary min-w-0 truncate font-normal">
            · {summary}
          </span>
        ) : null}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="mt-2 flex flex-col gap-2.5 rounded-md border border-border/80 bg-muted/20 px-3 py-2.5">
          <PropertyRow label="Project" htmlFor={projectId}>
            <ProjectSelect
              id={projectId}
              value={note.projectId}
              projects={projects}
              className={CONTROL}
              onValueChange={(next) => {
                const current = note.projectId
                if ((next ?? undefined) === (current ?? undefined)) return
                void runPropertyUpdate({ projectId: next })
              }}
            />
          </PropertyRow>

          <PropertyRow label="Type" htmlFor={typeId}>
            <InputGroup className={cn(CONTROL, "font-mono")}>
              <InputGroupAddon>
                <InputGroupText className="text-xs text-muted-foreground">
                  @
                </InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id={typeId}
                value={typeDraft}
                onChange={(event) => setTypeDraft(event.target.value)}
                onFocus={() => {
                  typeFocusedRef.current = true
                }}
                onBlur={() => {
                  typeFocusedRef.current = false
                  void saveType()
                }}
                placeholder="type/name"
                spellCheck={false}
              />
            </InputGroup>
          </PropertyRow>

          <PropertyRow label="Status" htmlFor={statusId}>
            <Select
              value={selectValue}
              onValueChange={(value: string | null) => void saveStatus(value)}
            >
              <SelectTrigger
                id={statusId}
                size="sm"
                className={cn(CONTROL, "w-full")}
              >
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value={STATUS_NONE}>None</SelectItem>
                  {NOTE_STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </PropertyRow>

          <PropertyRow label="Tags" htmlFor={tagId}>
            <div className="flex flex-col gap-1.5">
              {note.tags && note.tags.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {note.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="h-5 gap-0.5 py-0 pl-1.5 pr-0.5 text-xs font-normal"
                    >
                      {tag}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        className="size-5 text-muted-foreground hover:text-foreground"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => void removeTag(tag)}
                      >
                        <X />
                      </Button>
                    </Badge>
                  ))}
                </div>
              ) : null}
              <InputGroup className={CONTROL}>
                <InputGroupInput
                  id={tagId}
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
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    type="button"
                    size="icon-xs"
                    aria-label="Add tag"
                    onClick={() => void addTagFromInput()}
                  >
                    <Plus />
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </div>
          </PropertyRow>

          <Separator className="bg-border/80" />

          <PropertyRow label="Created">
            <span className="block pt-2 text-foreground">
              {formatTimestamp(note._creationTime)}
            </span>
          </PropertyRow>

          <PropertyRow label="Updated">
            <span className="block pt-2 text-foreground">
              {formatTimestamp(note.updatedAt)}
            </span>
          </PropertyRow>
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}