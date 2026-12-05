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
    return Response.json({ ok: false })
  }

  const requestText = proposal.requestText?.trim() ?? ""
  if (!requestText) {
    await failNoteAsk(client, proposalId)
    return Response.json({ ok: false })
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
    EDIT_NOTE_INSTRUCTIONS,
    "",
    "---",
    "",
    truncateNoteBody(note.body),
  ].join("\n")

  try {
    await generateText({
      model: getDefaultModelId(),
      instructions,
      prompt: requestText,
      tools,
      stopWhen: isStepCount(2),
    })
  } catch (error) {
    console.error(error)
    await failNoteAsk(client, proposalId)
    return Response.json({ ok: false })
  }

  const filled = await loadNoteEditProposal(client, proposalId)
  if (filled?.status === "pending" && !filled.aiEditId) {
    await failNoteAsk(client, proposalId)
    return Response.json({ ok: false })
  }
  return Response.json({ ok: true })
}
