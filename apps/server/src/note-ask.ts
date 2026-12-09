import { generateText, isStepCount } from "ai"

import {
  createAuthedConvexClient,
  failNoteAsk,
  loadNote,
  loadNoteEditProposal,
} from "./convex.js"
import { getDefaultModelId } from "./models.js"
import { EDIT_NOTE_INSTRUCTIONS, createEditNoteTool } from "./edit-note.js"

const NOTE_BODY_MAX = 8_000

function truncateNoteBody(body: string): string {
  if (body.length <= NOTE_BODY_MAX) return body
  return `${body.slice(0, NOTE_BODY_MAX)}\n\n[…truncated]`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function toolResultsFromSteps(
  steps: Array<{ toolResults?: unknown[] }>,
): Array<Record<string, unknown>> {
  const results: Array<Record<string, unknown>> = []
  for (const step of steps) {
    for (const raw of step.toolResults ?? []) {
      if (!isRecord(raw)) continue
      results.push(raw)
    }
  }
  return results
}

function toolHadSuccessfulEdit(
  steps: Array<{ toolResults?: unknown[] }>,
): boolean {
  for (const raw of toolResultsFromSteps(steps)) {
    const output = raw.output
    if (isRecord(output) && typeof output.editId === "string") return true
  }
  return false
}

function lastToolErrorFromSteps(
  steps: Array<{ toolResults?: unknown[] }>,
): string | null {
  let last: string | null = null
  for (const raw of toolResultsFromSteps(steps)) {
    const output = raw.output
    if (!isRecord(output) || typeof output.error !== "string") continue
    last = output.error
  }
  return last
}

export async function handleNoteAskPost(args: {
  body: unknown
  token: string
  convexUrl: string
}): Promise<Response> {
  if (!isRecord(args.body) || typeof args.body.proposalId !== "string") {
    return Response.json({ error: "proposalId is required" }, { status: 400 })
  }

  const proposalId = args.body.proposalId
  const client = createAuthedConvexClient(args.convexUrl, args.token)
  const proposal = await loadNoteEditProposal(client, proposalId)
  if (!proposal || proposal.origin !== "note") {
    return Response.json({ error: "Ask not found" }, { status: 404 })
  }
  if (proposal.status !== "pending") {
    return Response.json({ ok: true })
  }

  const note = await loadNote(client, proposal.noteId)
  if (!note) {
    await failNoteAsk(client, proposalId)
    return Response.json({ ok: false, error: "Note not found" })
  }

  const requestText = proposal.requestText?.trim() ?? ""
  if (!requestText) {
    await failNoteAsk(client, proposalId)
    return Response.json({ ok: false, error: "Empty ask" })
  }

  const tools = {
    editNote: createEditNoteTool({
      client,
      noteId: proposal.noteId,
      origin: "inline",
      proposalId,
    }),
  }
  const instructions = [
    `The user asked, from inside the note: ${requestText}`,
    "This ask must edit the note. Call editNote exactly once with the smallest exact block quote that covers the change.",
    EDIT_NOTE_INSTRUCTIONS,
    "",
    "---",
    "",
    truncateNoteBody(note.body),
  ].join("\n")

  let toolError: string | null = null
  try {
    const result = await generateText({
      model: getDefaultModelId(),
      instructions,
      prompt: requestText,
      tools,
      toolChoice: "required",
      stopWhen: [
        isStepCount(4),
        ({ steps }) => toolHadSuccessfulEdit(steps),
      ],
      prepareStep: ({ steps }) => {
        if (toolHadSuccessfulEdit(steps)) {
          return { toolChoice: "none" as const }
        }
        return { toolChoice: "required" as const }
      },
    })
    toolError = lastToolErrorFromSteps(result.steps)
  } catch (error) {
    console.error(error)
    const attached = await loadNoteEditProposal(client, proposalId)
    if (attached?.aiEditId) {
      return Response.json({ ok: true })
    }
    await failNoteAsk(client, proposalId)
    const message =
      error instanceof Error ? error.message : "Couldn't reach the model"
    return Response.json({ ok: false, error: message })
  }

  const filled = await loadNoteEditProposal(client, proposalId)
  if (filled?.aiEditId) {
    return Response.json({ ok: true })
  }
  if (filled?.status === "pending") {
    await failNoteAsk(client, proposalId)
  }
  return Response.json({
    ok: false,
    error: toolError
      ? `editNote failed: ${toolError}`
      : "Noema did not edit the note",
  })
}
