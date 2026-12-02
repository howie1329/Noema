import { generateText } from "ai"

import { getDefaultModelId, isKnownModelId } from "./models.js"
import { normalizeTitle, truncate } from "./title-utils.js"

const NOTE_BODY_INPUT_MAX = 8_000

export async function generateNoteTitleFromBody(args: {
  modelId?: string
  body: string
}): Promise<string | null> {
  const body = truncate(args.body.trim(), NOTE_BODY_INPUT_MAX)
  if (!body) return null

  const modelId =
    args.modelId && isKnownModelId(args.modelId)
      ? args.modelId
      : getDefaultModelId()

  const { text } = await generateText({
    model: modelId,
    instructions: [
      "Write a short note title for the sidebar (3–7 words).",
      "Describe the main topic of the note body.",
      "No quotes. No trailing period. Use sentence case.",
    ].join(" "),
    prompt: `Note body:\n${body}`,
    maxOutputTokens: 32,
    abortSignal: AbortSignal.timeout(3_000),
  })

  return normalizeTitle(text)
}