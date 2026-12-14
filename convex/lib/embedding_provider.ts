"use node"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import { APICallError, embed, embedMany } from "ai"
import { env } from "../_generated/server"
import { MODEL, DIMENSIONS } from "./embedding_config"

export class EmbeddingError extends Error {
  constructor(
    category: string,
    readonly transient = false,
    readonly retryAfter = 0,
  ) {
    super(category)
  }
}

function providerModel() {
  if (!env.OPENROUTER_API_KEY) throw new EmbeddingError("missing_key")
  const openRouter = createOpenRouter({
    apiKey: env.OPENROUTER_API_KEY,
  })
  return openRouter.textEmbeddingModel(MODEL)
}

function validVector(vector: number[]) {
  return (
    Array.isArray(vector) &&
    vector.length === DIMENSIONS &&
    vector.every(Number.isFinite) &&
    vector.some(Boolean)
  )
}

export async function queryVector(value: string) {
  const { embedding } = await embed({
    model: providerModel(),
    value,
    maxRetries: 0,
    abortSignal: AbortSignal.timeout(3000),
  })
  if (!validVector(embedding)) throw new EmbeddingError("invalid_vector")
  return embedding
}

export async function request(input: string[]) {
  let result
  try {
    result = await embedMany({
      model: providerModel(),
      values: input,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(30_000),
    })
  } catch (error) {
    if (!APICallError.isInstance(error) || !error.statusCode)
      throw new EmbeddingError("network_or_timeout", true)
    const status = error.statusCode
    if (status < 400) throw new EmbeddingError("invalid_response")
    const header = error.responseHeaders?.["retry-after"] ?? ""
    const delay = Number(header) * 1000 || Date.parse(header) - Date.now()
    throw new EmbeddingError(
      "http_" + status,
      status === 408 || status === 429 || status >= 500,
      Number.isFinite(delay) ? Math.max(0, delay) : 0,
    )
  }
  // Use OpenRouter’s response indices to pair vectors with section weights.
  const body = result.responses?.[0]?.body as
    { data?: { index: number }[] } | undefined
  const data = body?.data
  if (!Array.isArray(data) || data.length !== input.length)
    throw new EmbeddingError("invalid_response")
  const vectors: number[][] = []
  for (const [position, item] of data.entries()) {
    const index = item?.index
    const vector = result.embeddings[position]
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= input.length ||
      vectors[index] ||
      !validVector(vector)
    ) {
      throw new EmbeddingError("invalid_vector")
    }
    vectors[index] = vector
  }
  return vectors
}
