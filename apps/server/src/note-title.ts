import { createAuthedConvexClient, loadNote } from "./convex.js"
import { generateNoteTitleFromBody } from "./note-titles.js"

type NoteTitleRequestBody = {
  body?: unknown
  noteId?: unknown
  modelId?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

export async function handleNoteTitlePost(args: {
  body: unknown
  token: string
  convexUrl: string
}): Promise<Response> {
  if (!isRecord(args.body)) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const body = args.body as NoteTitleRequestBody
  if (typeof body.body !== "string") {
    return Response.json({ error: "body is required" }, { status: 400 })
  }

  const client = createAuthedConvexClient(args.convexUrl, args.token)

  if (body.noteId !== undefined) {
    if (typeof body.noteId !== "string") {
      return Response.json({ error: "Invalid noteId" }, { status: 400 })
    }
    const note = await loadNote(client, body.noteId)
    if (!note) {
      return Response.json({ error: "Note not found" }, { status: 404 })
    }
  }

  try {
    const modelId =
      typeof body.modelId === "string" ? body.modelId : undefined
    const title = await generateNoteTitleFromBody({
      modelId,
      body: body.body,
    })
    return Response.json({ title })
  } catch (error) {
    console.error("Failed to generate note title", error)
    return Response.json({ title: null })
  }
}