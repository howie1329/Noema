import {
  NOTE_STATUSES,
  normalizeNoteTags,
  type NoteStatus,
} from "../../../../convex/lib/note_properties.ts"

export type NotePropertyStage = {
  type?: string | null
  status?: NoteStatus | null
  tags?: string[]
}

export const STATUS_NONE = "__none__" as const

export function isStageEmpty(stage: NotePropertyStage): boolean {
  return (
    stage.type === undefined &&
    stage.status === undefined &&
    stage.tags === undefined
  )
}

export function isNoteStatus(value: string): value is NoteStatus {
  return (NOTE_STATUSES as readonly string[]).includes(value)
}

export function stageAgentField(
  stage: NotePropertyStage,
  field: "type" | "status" | "tags",
  value: unknown,
): NotePropertyStage {
  if (field === "type") {
    if (value === null || value === "") return { ...stage, type: null }
    if (typeof value !== "string") return stage
    return { ...stage, type: value }
  }
  if (field === "status") {
    if (value === null || value === "" || value === STATUS_NONE) {
      return { ...stage, status: null }
    }
    if (typeof value !== "string" || !isNoteStatus(value)) return stage
    return { ...stage, status: value }
  }
  if (Array.isArray(value)) {
    return { ...stage, tags: normalizeNoteTags(value.map(String)) }
  }
  if (typeof value === "string") {
    return {
      ...stage,
      tags: normalizeNoteTags(value.split(/[,]+/)),
    }
  }
  return stage
}

export function clearStagedField(
  stage: NotePropertyStage,
  field: keyof NotePropertyStage,
): NotePropertyStage {
  const next = { ...stage }
  delete next[field]
  return next
}

export function dismissStage(): NotePropertyStage {
  return {}
}

export function commitStagePatch(stage: NotePropertyStage): {
  type?: string | null
  status?: NoteStatus | null
  tags?: string[]
} {
  const patch: {
    type?: string | null
    status?: NoteStatus | null
    tags?: string[]
  } = {}
  if (stage.type !== undefined) patch.type = stage.type
  if (stage.status !== undefined) patch.status = stage.status
  if (stage.tags !== undefined) patch.tags = stage.tags
  return patch
}

export function displayedType(
  stage: NotePropertyStage,
  draft: string,
): string {
  if (stage.type !== undefined) return stage.type ?? ""
  return draft
}

export function displayedStatus(
  committed: NoteStatus | undefined,
  stage: NotePropertyStage,
): string {
  if (stage.status !== undefined) return stage.status ?? STATUS_NONE
  return committed ?? STATUS_NONE
}

export function displayedTags(
  committed: string[] | undefined,
  stage: NotePropertyStage,
): string[] {
  if (stage.tags !== undefined) return stage.tags
  return committed ?? []
}
