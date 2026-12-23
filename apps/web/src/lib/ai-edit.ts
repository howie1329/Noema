import type { Id } from "@convex/_generated/dataModel"
import type { UIMessage } from "ai"

import type { AiEditSpan } from "@/lib/ai-edit-splice"

export function isEditNoteTool(type: unknown) {
  return type === "tool-edit_note" || type === "tool-editNote"
}

export type EditNoteView =
  | { kind: "pending"; key: string }
  | { kind: "failed"; key: string }
  | { kind: "edit"; key: string; editId: Id<"aiEdits"> }

type ToolLikePart = {
  type: string
  state?: string
  toolCallId?: string
  output?: unknown
}

function asToolLikePart(part: UIMessage["parts"][number]): ToolLikePart {
  return part
}

function editIdFromOutput(output: unknown): string | null {
  if (typeof output !== "object" || output === null) return null
  if (!("editId" in output) || typeof output.editId !== "string") return null
  if ("error" in output) return null
  return output.editId
}

export function readEditNotePart(
  part: UIMessage["parts"][number],
  index: number,
): EditNoteView | null {
  const toolPart = asToolLikePart(part)
  if (!isEditNoteTool(toolPart.type)) return null
  const key = toolPart.toolCallId ?? `edit-${index}`
  if (
    toolPart.state === "input-streaming" ||
    toolPart.state === "input-available" ||
    toolPart.state === undefined
  ) {
    return { kind: "pending", key }
  }
  if (toolPart.state === "output-error") {
    return { kind: "failed", key }
  }
  if (toolPart.state !== "output-available") {
    return { kind: "pending", key }
  }
  const editId = editIdFromOutput(toolPart.output)
  if (!editId) return { kind: "failed", key }
  return { kind: "edit", key, editId: editId as Id<"aiEdits"> }
}

export function editLineCounts(edits: AiEditSpan[]): {
  added: number
  removed: number
} {
  let added = 0
  let removed = 0
  for (const edit of edits) {
    const oldLines =
      edit.oldMarkdown.length === 0 ? [] : edit.oldMarkdown.split("\n")
    const newLines =
      edit.newMarkdown.length === 0 ? [] : edit.newMarkdown.split("\n")
    const oldCounts = new Map<string, number>()
    const newCounts = new Map<string, number>()
    for (const line of oldLines) {
      oldCounts.set(line, (oldCounts.get(line) ?? 0) + 1)
    }
    for (const line of newLines) {
      newCounts.set(line, (newCounts.get(line) ?? 0) + 1)
    }
    for (const [line, count] of oldCounts) {
      removed += count - Math.min(count, newCounts.get(line) ?? 0)
    }
    for (const [line, count] of newCounts) {
      added += count - Math.min(count, oldCounts.get(line) ?? 0)
    }
  }
  return { added, removed }
}
