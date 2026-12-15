import type { ConvexHttpClient } from "convex/browser"
import { generateText } from "ai"

import { textFromMessageParts } from "./chat-messages.js"
import { patchChatTitle } from "./convex.js"
import { normalizeTitle, truncate } from "./title-utils.js"

const TITLE_INPUT_MAX = 2_000

export async function generateChatTitleFromUserMessage(args: {
  modelId: string
  noteTitle?: string
  userText: string
}): Promise<string | null> {
  const user = truncate(args.userText.trim(), TITLE_INPUT_MAX)
  if (!user) return null

  const { text } = await generateText({
    model: args.modelId,
    instructions: [
      "Write a short chat title for a narrow tab (2–4 words, at most 32 characters).",
      "Name the subject directly. Avoid phrases like Request for. Use the note title for context when a request is generic.",
      "No quotes. No trailing period. Use sentence case.",
    ].join(" "),
    prompt: `Note title: ${args.noteTitle ?? ""}\nUser message:\n${user}`,
    maxOutputTokens: 32,
  })

  return normalizeTitle(text)
}

/** Runs once per thread: call when the first user message is persisted. */
export async function autoTitleChatOnFirstUserMessage(args: {
  client: ConvexHttpClient
  chatId: string
  modelId: string
  noteTitle?: string
  userParts: unknown
}): Promise<void> {
  const { client, chatId, modelId, userParts } = args

  try {
    const userText = textFromMessageParts(userParts)
    const title = await generateChatTitleFromUserMessage({
      modelId,
      userText,
      noteTitle: args.noteTitle,
    })
    if (!title) return

    await patchChatTitle(client, { chatId, title })
  } catch (error) {
    console.error("Failed to auto-title chat", error)
  }
}
