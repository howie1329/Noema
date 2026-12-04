import { v } from "convex/values"

import type { Doc, Id } from "../_generated/dataModel"

export const NOTE_STATUSES = [
  "draft",
  "active",
  "blocked",
  "done",
  "archived",
] as const

export type NoteStatus = (typeof NOTE_STATUSES)[number]

export const noteStatus = v.union(
  v.literal("draft"),
  v.literal("active"),
  v.literal("blocked"),
  v.literal("done"),
  v.literal("archived"),
)

export function normalizeNoteType(input: string | null): string | undefined {
  if (input === null) {
    return undefined
  }
  const trimmed = input.trim()
  if (!trimmed) {
    return undefined
  }
  const withoutAt = trimmed.startsWith("@") ? trimmed.slice(1).trim() : trimmed
  return withoutAt || undefined
}

export function normalizeNoteTags(input: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of input) {
    const tag = raw.trim().toLowerCase()
    if (!tag || seen.has(tag)) {
      continue
    }
    seen.add(tag)
    out.push(tag)
  }
  return out
}

export type NoteExistingFields = Pick<
  Doc<"notes">,
  | "userId"
  | "title"
  | "body"
  | "type"
  | "status"
  | "tags"
  | "projectId"
  | "sidebarOrder"
>

export type NoteFieldPatch = {
  title?: string
  body?: string
  type?: string | null
  status?: NoteStatus | null
  tags?: string[]
  projectId?: Id<"projects"> | null
  sidebarOrder?: number | null
  updatedAt: number
}

export type NoteWriteFields = {
  userId: Id<"users">
  title: string
  body: string
  updatedAt: number
  type?: string
  status?: NoteStatus
  tags?: string[]
  projectId?: Id<"projects">
  sidebarOrder?: number
}

function applyOptionalStringField(
  result: NoteWriteFields,
  key: "type",
  existing: string | undefined,
  patchValue: string | null | undefined,
  normalize: (input: string) => string | undefined,
): void {
  if (patchValue === undefined) {
    if (existing !== undefined) {
      result[key] = existing
    }
    return
  }
  if (patchValue === null) {
    return
  }
  const normalized = normalize(patchValue)
  if (normalized !== undefined) {
    result[key] = normalized
  }
}

function applyOptionalStatusField(
  result: NoteWriteFields,
  existing: NoteStatus | undefined,
  patchValue: NoteStatus | null | undefined,
): void {
  if (patchValue === undefined) {
    if (existing !== undefined) {
      result.status = existing
    }
    return
  }
  if (patchValue === null) {
    return
  }
  result.status = patchValue
}

function applyOptionalProjectIdField(
  result: NoteWriteFields,
  existing: Id<"projects"> | undefined,
  patchValue: Id<"projects"> | null | undefined,
): void {
  if (patchValue === undefined) {
    if (existing !== undefined) {
      result.projectId = existing
    }
    return
  }
  if (patchValue === null) {
    return
  }
  result.projectId = patchValue
}

function applyOptionalTagsField(
  result: NoteWriteFields,
  existing: string[] | undefined,
  patchValue: string[] | undefined,
): void {
  if (patchValue === undefined) {
    if (existing !== undefined && existing.length > 0) {
      result.tags = existing
    }
    return
  }
  const normalized = normalizeNoteTags(patchValue)
  if (normalized.length > 0) {
    result.tags = normalized
  }
}

function applyOptionalSidebarOrderField(
  result: NoteWriteFields,
  existing: number | undefined,
  patchValue: number | null | undefined,
): void {
  if (patchValue === undefined) {
    if (existing !== undefined) {
      result.sidebarOrder = existing
    }
    return
  }
  if (patchValue === null) {
    return
  }
  result.sidebarOrder = patchValue
}

export function buildNoteFields(
  existing: NoteExistingFields,
  patch: NoteFieldPatch,
): NoteWriteFields {
  const result: NoteWriteFields = {
    userId: existing.userId,
    title: patch.title ?? existing.title,
    body: patch.body ?? existing.body,
    updatedAt: patch.updatedAt,
  }

  applyOptionalStringField(result, "type", existing.type, patch.type, (value) =>
    normalizeNoteType(value),
  )
  applyOptionalStatusField(result, existing.status, patch.status)
  applyOptionalTagsField(result, existing.tags, patch.tags)
  applyOptionalProjectIdField(result, existing.projectId, patch.projectId)
  applyOptionalSidebarOrderField(
    result,
    existing.sidebarOrder,
    patch.sidebarOrder,
  )

  return result
}