import { api } from "@convex/_generated/api"
import type { Doc, Id } from "@convex/_generated/dataModel"
import {
  NOTE_STATUSES,
  type NoteStatus,
  normalizeNoteTags,
  normalizeNoteType,
} from "@convex/lib/note_properties"
import { Button as UiButton } from "@ui-sdk/react/button"
import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxLabel,
  ComboboxList,
  ComboboxValue,
} from "@ui-sdk/react/combobox"
import { Field, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select"
import { useMutation } from "convex/react"
import { Check, ChevronRight, X } from "lucide-react"
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react"

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@workspace/ui/components/collapsible"
import { Separator } from "@workspace/ui/components/separator"
import { ProjectSelect } from "@/components/shell/project-select"
import { useWorkspaceProjects } from "@/hooks/use-workspace-projects"
import {
  clearStagedField,
  commitStagePatch,
  dismissStage,
  displayedStatus,
  displayedTags,
  displayedType,
  isStageEmpty,
  stageAgentField,
  STATUS_NONE,
  type NotePropertyStage,
} from "@/lib/note-property-stage"
import { toastConvexError } from "@/lib/toast-convex-error"
import { cn } from "@workspace/ui/lib/utils"

const STATUS_LABELS: Record<NoteStatus, string> = {
  draft: "Draft",
  active: "Active",
  blocked: "Blocked",
  done: "Done",
  archived: "Archived",
}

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
  label: ReactNode
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr] items-start gap-x-3 gap-y-1 font-sans text-xs">
      {typeof label === "string" ? (
        <label htmlFor={htmlFor} className="pt-2 text-muted-foreground">
          {label}
        </label>
      ) : (
        <div className="pt-2 text-muted-foreground">{label}</div>
      )}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function isAgentSource(source: string | undefined) {
  return source === "agent"
}

type NotePropertiesPanelProps = {
  note: Doc<"notes">
  noteId: Id<"notes">
}

export function NotePropertiesPanel({ note, noteId }: NotePropertiesPanelProps) {
  const updateNote = useMutation(api.notes.update)
  const { projects } = useWorkspaceProjects()
  const [typeDraft, setTypeDraft] = useState(note.type ?? "")
  const [stage, setStage] = useState<NotePropertyStage>({})
  const typeFocusedRef = useRef(false)
  const savingRef = useRef(false)
  const projectId = useId()

  const hasAnyProperty = Boolean(
    note.projectId ||
      note.type ||
      note.status ||
      (note.tags && note.tags.length > 0) ||
      !isStageEmpty(stage),
  )

  useEffect(() => {
    setStage({})
    setTypeDraft(note.type ?? "")
  }, [noteId])

  useEffect(() => {
    if (!typeFocusedRef.current && stage.type === undefined) {
      setTypeDraft(note.type ?? "")
    }
  }, [note.type, noteId, stage.type])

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
    if (stage.type !== undefined) return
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
  }, [note.type, runPropertyUpdate, stage.type, typeDraft])

  const acceptStaged = useCallback(async () => {
    const patch = commitStagePatch(stage)
    if (Object.keys(patch).length === 0) return
    await runPropertyUpdate(patch)
    setStage(dismissStage())
    if (patch.type !== undefined) {
      setTypeDraft(patch.type ?? "")
    }
  }, [runPropertyUpdate, stage])

  const typeValue = displayedType(stage, typeDraft)
  const statusValue = displayedStatus(note.status, stage)
  const tagsValue = displayedTags(note.tags, stage)
  const typeStaged = stage.type !== undefined
  const statusStaged = stage.status !== undefined
  const tagsStaged = stage.tags !== undefined
  const showReview = !isStageEmpty(stage)

  return (
    <Collapsible
      key={noteId}
      defaultOpen={hasAnyProperty}
      className="mt-3 shrink-0 font-sans"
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

          <Field className="grid grid-cols-[7.5rem_1fr] items-start gap-x-3 gap-y-1 font-sans text-xs">
            <FieldLabel className="pt-2 text-muted-foreground">
              Note type
            </FieldLabel>
            <Input
              value={typeValue}
              className={cn(
                CONTROL,
                "w-full border bg-background px-2 font-mono",
                typeStaged && "text-muted-foreground",
              )}
              placeholder="type/name"
              spellCheck={false}
              onValueChange={(value, details) => {
                if (isAgentSource(details.source)) {
                  setStage((current) => stageAgentField(current, "type", value))
                  return
                }
                setTypeDraft(value)
                if (stage.type !== undefined) {
                  setStage((current) => clearStagedField(current, "type"))
                }
              }}
              onFocus={() => {
                typeFocusedRef.current = true
              }}
              onBlur={() => {
                typeFocusedRef.current = false
                void saveType()
              }}
            />
          </Field>

          <PropertyRow label="Note status">
            <Select
              value={statusValue}
              items={[
                { value: STATUS_NONE, label: "None" },
                ...NOTE_STATUSES.map((status) => ({
                  value: status,
                  label: STATUS_LABELS[status],
                })),
              ]}
              onValueChange={(value, details) => {
                const next = typeof value === "string" ? value : STATUS_NONE
                if (isAgentSource(details.source)) {
                  setStage((current) =>
                    stageAgentField(current, "status", next),
                  )
                  return
                }
                if (stage.status !== undefined) {
                  setStage((current) => clearStagedField(current, "status"))
                }
                const nextStatus =
                  next === STATUS_NONE ? null : (next as NoteStatus)
                if ((nextStatus ?? undefined) === (note.status ?? undefined)) {
                  return
                }
                void runPropertyUpdate({ status: nextStatus })
              }}
            >
              <SelectLabel className="sr-only">Note status</SelectLabel>
              <SelectTrigger
                className={cn(
                  CONTROL,
                  "flex w-full items-center justify-between border bg-background px-2",
                  statusStaged && "text-muted-foreground",
                )}
              >
                <SelectValue placeholder="None" />
              </SelectTrigger>
              <SelectContent className="z-50 min-w-40 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
                <SelectItem
                  value={STATUS_NONE}
                  className="flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-xs outline-none data-highlighted:bg-accent"
                >
                  None
                  <SelectItemIndicator>
                    <Check className="size-3" />
                  </SelectItemIndicator>
                </SelectItem>
                {NOTE_STATUSES.map((status) => (
                  <SelectItem
                    key={status}
                    value={status}
                    className="flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-xs outline-none data-highlighted:bg-accent"
                  >
                    {STATUS_LABELS[status]}
                    <SelectItemIndicator>
                      <Check className="size-3" />
                    </SelectItemIndicator>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </PropertyRow>

          <Combobox
            multiple
            allowCustomValue
            value={tagsValue}
            itemToLabel={(tag) => tag}
            onValueChange={(value, details) => {
              const raw = Array.isArray(value)
                ? value.map(String)
                : typeof value === "string"
                  ? [value]
                  : []
              const next = normalizeNoteTags(raw)
              if (isAgentSource(details.source)) {
                setStage((current) => stageAgentField(current, "tags", next))
                return
              }
              if (stage.tags !== undefined) {
                setStage((current) => clearStagedField(current, "tags"))
              }
              const currentTags = note.tags ?? []
              if (
                next.length === currentTags.length &&
                next.every((tag, index) => tag === currentTags[index])
              ) {
                return
              }
              void runPropertyUpdate({ tags: next })
            }}
          >
            <div className="grid grid-cols-[7.5rem_1fr] items-start gap-x-3 gap-y-1 font-sans text-xs">
              <ComboboxLabel className="pt-2 text-muted-foreground">
                Note tags
              </ComboboxLabel>
              <ComboboxChips
                className={cn(
                  CONTROL,
                  "flex min-h-8 flex-wrap items-center gap-1 border bg-background px-1.5 py-0.5",
                  tagsStaged && "text-muted-foreground",
                )}
              >
                <ComboboxValue>
                  {(state) =>
                    (state.value as string[]).map((tag, index) => (
                      <ComboboxChip
                        key={tag}
                        value={tag}
                        className="inline-flex h-5 items-center gap-0.5 rounded-md border px-1.5 text-xs font-normal"
                      >
                        {state.labels[index] ?? tag}
                        <ComboboxChipRemove
                          aria-label={`Remove tag ${tag}`}
                          className="inline-flex size-4 items-center justify-center text-muted-foreground"
                        >
                          <X className="size-3" />
                        </ComboboxChipRemove>
                      </ComboboxChip>
                    ))
                  }
                </ComboboxValue>
                <ComboboxInput
                  placeholder="Add tag"
                  className="min-w-16 flex-1 bg-transparent text-xs outline-none"
                />
              </ComboboxChips>
            </div>
            <ComboboxContent className="z-50 min-w-40 rounded-md border bg-popover p-1 text-popover-foreground shadow-md">
              <ComboboxEmpty className="px-2 py-1.5 text-xs text-muted-foreground">
                Type a tag and press Enter
              </ComboboxEmpty>
              <ComboboxList>
                {tagsValue.map((tag) => (
                  <ComboboxItem
                    key={tag}
                    value={tag}
                    className="flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-xs outline-none data-highlighted:bg-accent"
                  >
                    {tag}
                    <ComboboxItemIndicator>
                      <Check className="size-3" />
                    </ComboboxItemIndicator>
                  </ComboboxItem>
                ))}
              </ComboboxList>
            </ComboboxContent>
          </Combobox>

          {showReview ? (
            <div className="flex justify-end gap-2">
              <UiButton
                className="inline-flex h-8 items-center rounded-md border px-3 text-xs"
                onClick={() => {
                  setStage(dismissStage())
                  setTypeDraft(note.type ?? "")
                }}
              >
                Dismiss
              </UiButton>
              <UiButton
                className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-xs text-primary-foreground"
                data-agent-confirm="Commit the proposed note properties"
                onClick={() => void acceptStaged()}
              >
                Accept
              </UiButton>
            </div>
          ) : null}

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
