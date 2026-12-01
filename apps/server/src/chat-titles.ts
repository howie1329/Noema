import type { ConvexHttpClient } from "convex/browser"
import { generateText } from "ai"

import { textFromMessageParts } from "./chat-messages.js"
import { patchChatTitle } from "./convex.js"

const TITLE_INPUT_MAX = 2_000

function truncate(input: string, max: number): string {
  if (input.length <= max) return input
  return `${input.slice(0, max)}…`
}

function normalizeTitle(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\s+/g, " ")
  if (!trimmed) return null
  const singleLine = trimmed.split(/\r?\n/)[0]?.trim() ?? ""
  if (!singleLine) return null
  if (singleLine.length > 80) {
    return singleLine.slice(0, 77).trimEnd() + "…"
  }
  return singleLine
}

export async function generateChatTitleFromUserMessage(args: {
  modelId: string
  userText: string
}): Promise<string | null> {
  const user = truncate(args.userText.trim(), TITLE_INPUT_MAX)
  if (!user) return null

  const { text } = await generateText({
    model: args.modelId,
    instructions: [
      "Write a short chat title for the sidebar (3–7 words).",
      "Describe the topic of the user's message.",
      "No quotes. No trailing period. Use sentence case.",
    ].join(" "),
    prompt: `User message:\n${user}`,
    maxOutputTokens: 32,
  })

  return normalizeTitle(text)
}

/** Runs once per thread: call when the first user message is persisted. */
export async function autoTitleChatOnFirstUserMessage(args: {
  client: ConvexHttpClient
  chatId: string
  modelId: string
  userParts: unknown
}): Promise<void> {
  const { client, chatId, modelId, userParts } = args

  try {
    const userText = textFromMessageParts(userParts)
    const title = await generateChatTitleFromUserMessage({
      modelId,
      userText,
    })
    if (!title) return

    await patchChatTitle(client, { chatId, title })
  } catch (error) {
    console.error("Failed to auto-title chat", error)
  }
}