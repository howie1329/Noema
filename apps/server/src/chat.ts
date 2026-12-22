import { loadMemory } from "./memory.js"
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  generateId,
  stepCountIs,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai"

import {
  createAuthedConvexClient,
  loadChat,
  loadMessages,
  loadNote,
  loadProject,
  patchChatMessage,
  upsertChatMessage,
  type MessageDoc,
} from "./convex.js"
import { prepareNoteRequest } from "./chat-tools.js"
import { autoTitleChatOnFirstUserMessage } from "./chat-titles.js"
import { getDefaultModelId, isKnownModelId } from "./models.js"
import { textFromMessageParts } from "./chat-messages.js"

function buildProjectContextInstructions(project: {
  name: string
  instructions?: string
}): string {
  const lines = [
    `Project: "${project.name.trim() || "Untitled"}".`,
    "Follow the project instructions when they apply.",
  ]
  if (project.instructions?.trim()) {
    lines.push("", "Project instructions:", project.instructions.trim())
  }
  return lines.join("\n")
}

type ChatRequestBody = {
  id?: unknown
  chatId?: unknown
  message?: unknown
  messages?: unknown
  modelId?: unknown
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function isUiMessage(value: unknown): value is UIMessage {
  if (!isRecord(value)) return false
  if (typeof value.id !== "string") return false
  if (
    value.role !== "system" &&
    value.role !== "user" &&
    value.role !== "assistant"
  ) {
    return false
  }
  return Array.isArray(value.parts)
}

function compactParts(parts: UIMessage["parts"]) {
  return parts.map((part) => {
    if (part.type === "tool-memory") return { ...part, input: {} }
    if (
      (part.type === "tool-read_note" || part.type === "tool-summarize_note") &&
      part.state === "output-available"
    ) {
      const output = isRecord(part.output) ? part.output : {}
      return {
        ...part,
        output: {
          id: output.id,
          revision: output.revision,
          complete: output.complete,
          error: output.error,
        },
      }
    }
    return part
  })
}

function messageDocToUiMessage(doc: MessageDoc): UIMessage {
  return {
    id: doc.uiId,
    role: doc.role,
    parts: doc.parts as UIMessage["parts"],
    ...(doc.metadata !== undefined ? { metadata: doc.metadata } : {}),
  }
}

export async function handleChatPost(args: {
  signal?: AbortSignal
  body: unknown
  token: string
  convexUrl: string
}): Promise<Response> {
  if (!isRecord(args.body)) {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const body = args.body as ChatRequestBody
  const chatId =
    typeof body.chatId === "string"
      ? body.chatId
      : typeof body.id === "string"
        ? body.id
        : null
  if (!chatId) {
    return Response.json({ error: "chatId is required" }, { status: 400 })
  }

  const incomingMessage = isUiMessage(body.message)
    ? body.message
    : Array.isArray(body.messages)
      ? [...body.messages].reverse().find(isUiMessage)
      : null
  if (!incomingMessage || incomingMessage.role !== "user") {
    return Response.json({ error: "user message is required" }, { status: 400 })
  }

  const requestedModelId =
    typeof body.modelId === "string" ? body.modelId : undefined

  const client = createAuthedConvexClient(args.convexUrl, args.token)
  const chat = await loadChat(client, chatId)
  if (!chat) {
    return Response.json({ error: "Chat not found" }, { status: 404 })
  }

  const modelId =
    requestedModelId && isKnownModelId(requestedModelId)
      ? requestedModelId
      : isKnownModelId(chat.modelId)
        ? chat.modelId
        : getDefaultModelId()

  const [previous, memory] = await Promise.all([
    loadMessages(client, chatId),
    loadMemory(client, chatId),
  ])
  const withoutDup = previous.filter(
    (row) => row.uiId !== incomingMessage.id && row.role !== "system",
  )
  const isFirstUserMessage = withoutDup.length === 0

  const uiMessages: UIMessage[] = [
    ...withoutDup.map(messageDocToUiMessage),
    incomingMessage,
  ]

  const note = chat.noteId ? await loadNote(client, chat.noteId) : undefined
  if (note === null)
    return Response.json({ error: "Note not found" }, { status: 404 })
  const noteTitle = note?.title
  const project = chat.projectId
    ? await loadProject(client, chat.projectId)
    : undefined
  const messages = await convertToModelMessages(
    uiMessages.map((message) => ({
      ...message,
      parts: message.parts.filter(
        (part) =>
          part.type !== "tool-memory" &&
          part.type !== "tool-read_note" &&
          part.type !== "tool-summarize_note",
      ),
    })),
    { ignoreIncompleteToolCalls: true },
  )
  let options
  try {
    options = prepareNoteRequest({
      client,
      note,
      memory,
      folderId: project?.archived ? undefined : project?._id,
      chatId,
      model: modelId,
      messages,
      signal: args.signal,
      request: textFromMessageParts(incomingMessage.parts),
      instructions: [
        project && buildProjectContextInstructions(project),
        note && "Scoped note title: " + JSON.stringify(note.title),
        "For summaries, lead with the main point. Group decisions and next steps under brief headings when helpful. Keep simple answers short.",
      ]
        .filter(Boolean)
        .join("\n"),
    })
  } catch {
    return Response.json(
      { error: "Request too large. Shorten it or remove attachments." },
      { status: 413 },
    )
  }

  await upsertChatMessage(client, {
    chatId,
    uiId: incomingMessage.id,
    role: "user",
    parts: incomingMessage.parts,
    metadata: incomingMessage.metadata,
    status: "done",
  })

  const assistantUiId = generateId()
  await upsertChatMessage(client, {
    chatId,
    uiId: assistantUiId,
    questionUiId: incomingMessage.id,
    role: "assistant",
    parts: [],
    status: "streaming",
    modelId,
  })

  if (isFirstUserMessage) {
    void autoTitleChatOnFirstUserMessage({
      client,
      chatId,
      modelId,
      noteTitle,
      userParts: incomingMessage.parts,
    })
  }

  const result = streamText({ ...options, stopWhen: stepCountIs(6) })

  // Ensure persistence completes even if the browser disconnects.
  void result.consumeStream()

  let lastPersistAt = 0

  return createUIMessageStreamResponse({
    stream: toUIMessageStream({
      stream: result.stream,
      originalMessages: uiMessages,
      generateMessageId: () => assistantUiId,
      onStepEnd: async ({ responseMessage }) => {
        const now = Date.now()
        if (now - lastPersistAt < 500) return
        lastPersistAt = now
        try {
          await patchChatMessage(client, {
            chatId,
            uiId: assistantUiId,
            parts: compactParts(responseMessage.parts),
            status: "streaming",
            modelId,
          })
        } catch (error) {
          console.error("Failed to checkpoint assistant message", error)
        }
      },
      onEnd: async ({ responseMessage, outcome }) => {
        try {
          if (outcome.status === "failed") {
            const errorText =
              outcome.error instanceof Error
                ? outcome.error.message
                : typeof outcome.error === "string"
                  ? outcome.error
                  : "Chat stream failed"
            await patchChatMessage(client, {
              chatId,
              uiId: assistantUiId,
              parts: compactParts(responseMessage.parts),
              status: "error",
              modelId,
              errorText,
            })
            return
          }
          await patchChatMessage(client, {
            chatId,
            uiId: assistantUiId,
            parts: compactParts(responseMessage.parts),
            status: outcome.status === "completed" ? "done" : "error",
            modelId,
            errorText:
              outcome.status === "aborted" ? "Stream aborted" : undefined,
          })
        } catch (error) {
          console.error("Failed to finalize assistant message", error)
        }
      },
      onError: (error) => {
        console.error(
          "Chat stream error",
          error instanceof Error ? error.name : "unknown",
        )
        return "Chat stream failed. Try again."
      },
    }),
    headers: {
      "X-Noema-Assistant-Id": assistantUiId,
    },
  })
}
