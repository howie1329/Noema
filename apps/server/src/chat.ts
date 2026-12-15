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
import { createChatTools } from "./chat-tools.js"
import { autoTitleChatOnFirstUserMessage } from "./chat-titles.js"
import { getDefaultModelId, isKnownModelId } from "./models.js"
import { EDIT_NOTE_INSTRUCTIONS } from "./edit-note.js"

const NOTE_BODY_MAX = 8_000

function truncateNoteBody(body: string): string {
  if (body.length <= NOTE_BODY_MAX) return body
  return `${body.slice(0, NOTE_BODY_MAX)}\n\n[…truncated]`
}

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

function buildNoteContextInstructions(note: {
  title: string
  body: string
}): string {
  return [
    `The user is chatting in the context of their note "${note.title.trim() || "Untitled"}".`,
    "Use the note below when it helps answer their question.",
    EDIT_NOTE_INSTRUCTIONS,
    "",
    "---",
    "",
    truncateNoteBody(note.body),
  ].join("\n")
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

function messageDocToUiMessage(doc: MessageDoc): UIMessage {
  return {
    id: doc.uiId,
    role: doc.role,
    parts: doc.parts as UIMessage["parts"],
    ...(doc.metadata !== undefined ? { metadata: doc.metadata } : {}),
  }
}

export async function handleChatPost(args: {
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

  const previous = await loadMessages(client, chatId)
  const withoutDup = previous.filter(
    (row) => row.uiId !== incomingMessage.id && row.role !== "system",
  )
  const isFirstUserMessage = withoutDup.length === 0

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
    role: "assistant",
    parts: [],
    status: "streaming",
    modelId,
  })

  const uiMessages: UIMessage[] = [
    ...withoutDup.map(messageDocToUiMessage),
    incomingMessage,
  ]

  let noteTitle: string | undefined
  let instructions: string | undefined
  if (chat.noteId) {
    const note = await loadNote(client, chat.noteId)
    if (note) {
      noteTitle = note.title
      instructions = buildNoteContextInstructions(note)
    }
  }
  if (chat.projectId) {
    const project = await loadProject(client, chat.projectId)
    if (project) {
      const projectBlock = buildProjectContextInstructions(project)
      instructions = instructions
        ? `${instructions}\n\n---\n\n${projectBlock}`
        : projectBlock
    }
  }

  if (isFirstUserMessage) {
    void autoTitleChatOnFirstUserMessage({
      client,
      chatId,
      modelId,
      noteTitle,
      userParts: incomingMessage.parts,
    })
  }

  const tools = createChatTools({
    client,
    defaultNoteId: chat.noteId,
    chatId,
  })

  const modelMessages = await convertToModelMessages(uiMessages, {
    tools,
    ignoreIncompleteToolCalls: true,
  })

  const result = streamText({
    model: modelId,
    messages: modelMessages,
    tools,
    stopWhen: stepCountIs(4),
    instructions: [
      instructions,
      "For summaries, lead with the main point. Use short paragraphs and group distinct priorities, decisions or next steps under brief Markdown headings when helpful. Keep simple answers short.",
    ]
      .filter(Boolean)
      .join("\n\n"),
  })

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
            parts: responseMessage.parts,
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
              parts: responseMessage.parts,
              status: "error",
              modelId,
              errorText,
            })
            return
          }
          await patchChatMessage(client, {
            chatId,
            uiId: assistantUiId,
            parts: responseMessage.parts,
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
        console.error("Chat stream error", error)
        return error instanceof Error ? error.message : "Chat stream failed"
      },
    }),
    headers: {
      "X-Noema-Assistant-Id": assistantUiId,
    },
  })
}
