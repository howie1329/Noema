import { loadMemory } from "./memory.js"
import { generateText, isStepCount } from "ai"

import {
  createAuthedConvexClient,
  failNoteAsk,
  loadNote,
  loadNoteEditProposal,
} from "./convex.js"
import { getDefaultModelId } from "./models.js"
import { prepareNoteRequest } from "./chat-tools.js"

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
  signal?: AbortSignal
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
  if (proposal.aiEditId || proposal.status !== "pending") {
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

  if (proposal.baseBodyRevision !== (note.bodyRevision ?? 0)) {
    await failNoteAsk(client, proposalId)
    return Response.json({ ok: false, error: "The note changed. Try again." })
  }
  let toolError: string | null = null
  try {
    const model = getDefaultModelId()
    const options = await prepareNoteRequest({
      client,
      note,
      memory: await loadMemory(client, note._id),
      proposalId,
      model,
      request: requestText,
      signal: args.signal,
      messages: [{ role: "user", content: requestText }],
      anchor: proposal.anchorSnippet ?? "",
      instructions:
        "This inline ask requests an edit. Read passages as needed, then call edit_note once. If the target is uncertain, stop without editing and explain why.",
    })
    const result = await generateText({
      ...options,
      stopWhen: [isStepCount(6), ({ steps }) => toolHadSuccessfulEdit(steps)],
    })
    toolError = lastToolErrorFromSteps(result.steps) ?? result.text
  } catch (error) {
    console.error(
      "Inline edit failed",
      error instanceof Error ? error.name : "unknown",
    )
    const attached = await loadNoteEditProposal(client, proposalId)
    if (attached?.aiEditId) {
      return Response.json({ ok: true })
    }
    await failNoteAsk(client, proposalId)
    const message =
      error instanceof Error && error.message.startsWith("Could not identify")
        ? error.message
        : "Couldn’t complete the edit. Try again."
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
      ? `edit_note failed: ${toolError}`
      : "Noema did not edit the note",
  })
}
