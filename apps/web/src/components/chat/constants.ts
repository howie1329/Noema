import { CHAT_SUGGESTIONS } from "@/lib/shell-fixtures"

export const CHAT_MODELS = [
  { id: "openai/gpt-4.1-mini", name: "GPT-4.1 Mini" },
] as const

export type ChatModelId = (typeof CHAT_MODELS)[number]["id"]

export const DEFAULT_CHAT_MODEL_ID: ChatModelId = CHAT_MODELS[0].id

export const CHAT_MODEL_NAMES = Object.fromEntries(
  CHAT_MODELS.map((model) => [model.id, model.name]),
) as Record<ChatModelId, string>

export { CHAT_SUGGESTIONS }