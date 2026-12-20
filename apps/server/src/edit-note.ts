import { tool } from "ai"
import { z } from "zod"

import { createAiEdit } from "./convex.js"
import type { ConvexHttpClient } from "convex/browser"

export const EDIT_NOTE_INSTRUCTIONS = [
  "When the user asks for a change to this note, call editNote.",
  "editNote already targets this note. Do not pass a note id.",
  "Never call proposeNoteEdit for a change the user asked for. proposeNoteEdit is only for edits nobody asked for.",
  "oldMarkdown must be copied verbatim from the original Markdown provided in context or read_note — same punctuation, emphasis markers, and line breaks.",
  "Prefer one whole top-level block (a paragraph, heading, or list). Do not invent wording for oldMarkdown.",
  "Use an empty oldMarkdown to append newMarkdown.",
  "Prefer a small edit over rewriting the note. Pass at most 5 edits.",
  "Only for missing or ambiguous quotes, retry once with a longer exact quote copied from the note.",
  "After editNote succeeds, stop. The edit is pending. Let the edit card confirm application. Do not ask the user to accept it.",
].join(" ")

const editNoteInputSchema = z.object({
  edits: z
    .array(
      z.object({
        oldMarkdown: z
          .string()
          .describe(
            "Exact Markdown of one or more whole top-level blocks. Empty string appends newMarkdown.",
          ),
        newMarkdown: z
          .string()
          .describe("Replacement Markdown. Empty string deletes oldMarkdown."),
      }),
    )
    .max(5)
    .describe("Up to 5 block edits, applied in order."),
  reason: z
    .string()
    .max(500)
    .describe(
      "One short sentence shown on the edit card. At most 500 characters.",
    ),
})

function toolError(error: string): { error: string } {
  return { error }
}

export function createEditNoteTool(args: {
  client: ConvexHttpClient
  noteId: string
  expectedBodyRevision: number
  canEdit: () => boolean
  origin: "chat" | "inline"
  chatId?: string
  proposalId?: string
}) {
  let submitted = false
  let attempts = 0
  return tool({
    description:
      "Queue one or more whole-block Markdown edits to the note the user asked to change. Targets the current note. Validates the quotes, records the edit, and does not wait for an accept step.",
    inputSchema: editNoteInputSchema,
    execute: async (
      input,
    ): Promise<
      | {
          editId: string
          edits: { oldMarkdown: string; newMarkdown: string }[]
          reason: string
        }
      | { error: string }
    > => {
      if (submitted || attempts >= 2 || !args.canEdit())
        return toolError("Edit unavailable")
      attempts++
      submitted = true
      const result = await createAiEdit(args.client, {
        noteId: args.noteId,
        expectedBodyRevision: args.expectedBodyRevision,
        proposalId: args.proposalId,
        chatId: args.chatId,
        origin: args.origin,
        edits: input.edits,
        reason: input.reason,
      })
      if (!result.ok) {
        submitted = result.error !== "missing" && result.error !== "ambiguous"
        return toolError(
          result.error === "stale"
            ? "This note changed. Ask the user to try again."
            : result.error,
        )
      }
      return {
        editId: result.editId,
        edits: result.edits,
        reason: result.reason,
      }
    },
  })
}
