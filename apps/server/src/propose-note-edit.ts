/**
 * Unrequested note edits still go through this file: outside agents over MCP,
 * scheduled jobs, and unprompted suggestions. The user accepts or rejects them.
 * When the user asks for a change — a note-scoped chat or an inline `@ Noema`
 * line — use `editNote` in `edit-note.ts`. That path writes the note directly.
 */
import { jsonSchema, tool } from "ai"

import {
  createNoteEditProposal,
  fillNoteAsk,
  type CreateNoteEditProposalResult,
} from "./convex.js"
import type { ConvexHttpClient } from "convex/browser"

export const PROPOSE_NOTE_EDIT_INSTRUCTIONS = [
  "Call proposeNoteEdit only for a change the user did not ask for. When the user asks for an edit, call editNote instead.",
  "Copy oldText exactly from the note, long enough that it appears once.",
  "Use an empty oldText to append newText. Use an empty newText to delete the oldText span.",
  "Call proposeNoteEdit at most once per user message unless the tool returns an error. If it returns an error, retry once with a longer exact quote.",
  "Say in the same reply what you proposed.",
  "Do not claim the note was already changed. The user accepts or rejects the proposal.",
  "If the user asks you to explain a proposal, answer in prose and do not call proposeNoteEdit.",
].join(" ")

const proposeNoteEditInputSchema = jsonSchema<{
  oldText: string
  newText: string
  reason: string
}>({
  type: "object",
  additionalProperties: false,
  required: ["oldText", "newText", "reason"],
  properties: {
    oldText: {
      type: "string",
      description:
        "Exact Markdown copied from the note. Empty string appends newText. Must occur once in the note.",
    },
    newText: {
      type: "string",
      description: "Replacement Markdown. Empty string deletes oldText.",
    },
    reason: {
      type: "string",
      description:
        "One short sentence shown on the review card. At most 500 characters.",
    },
  },
})

export function createFillNoteAskTool(args: {
  client: ConvexHttpClient
  proposalId: string
}) {
  return tool({
    description:
      "Propose one Markdown span change for this in-note ask. Stores the review proposal and does not change the note.",
    inputSchema: proposeNoteEditInputSchema,
    execute: async (input): Promise<CreateNoteEditProposalResult> => {
      return await fillNoteAsk(args.client, {
        proposalId: args.proposalId,
        oldText: input.oldText,
        newText: input.newText,
        reason: input.reason,
      })
    },
  })
}

export function createProposeNoteEditTool(args: {
  client: ConvexHttpClient
  chatId: string
  messageUiId: string
}) {
  return tool({
    description:
      "Propose one Markdown span change to the note this chat is scoped to. Stores a review proposal and does not change the note.",
    inputSchema: proposeNoteEditInputSchema,
    execute: async (input, options): Promise<CreateNoteEditProposalResult> => {
      return await createNoteEditProposal(args.client, {
        chatId: args.chatId,
        messageUiId: args.messageUiId,
        toolCallId: options.toolCallId,
        oldText: input.oldText,
        newText: input.newText,
        reason: input.reason,
      })
    },
  })
}
