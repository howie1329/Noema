/** Curated model catalog stub for 0.2. Expand when the picker UI lands. */
export const MODEL_CATALOG = [
  {
    id: "openai/gpt-4.1-mini",
    label: "GPT-4.1 Mini",
    default: true,
    contextWindow: 1_047_576,
    maxOutputTokens: 32_768,
    encoding: "o200k_base",
    requestLimit: 64_000,
    responseReserve: 8_192,
    toolReserve: 12_000,
    safetyMargin: 4_096,
  },
] as const

export type ModelId = (typeof MODEL_CATALOG)[number]["id"]

export function getDefaultModelId(): ModelId {
  const fallback = MODEL_CATALOG.find((model) => model.default) ?? MODEL_CATALOG[0]
  return fallback.id
}

export function isKnownModelId(modelId: string): modelId is ModelId {
  return MODEL_CATALOG.some((model) => model.id === modelId)
}
