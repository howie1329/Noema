"use node"

import { createHash } from "node:crypto"
import { createOpenRouter } from "@openrouter/ai-sdk-provider"
import { APICallError, embedMany } from "ai"
import { v } from "convex/values"
import { Tiktoken } from "js-tiktoken/lite"
import cl100k from "js-tiktoken/ranks/cl100k_base"
import { internal } from "./_generated/api"
import { env, internalAction } from "./_generated/server"
import {
  MODEL,
  VERSION,
  DIMENSIONS,
  SECTION_TOKENS,
} from "./lib/embedding_config"

let tokenizer: Tiktoken | undefined

export function splitInput(input: string) {
  const encoding = (tokenizer ??= new Tiktoken(cl100k))
  const encode = (text: string) => encoding.encode(text, [], [])
  const tokens = encode(input)
  const sections = []
  let offset = 0
  for (let start = 0; start < tokens.length;) {
    let end = Math.min(start + SECTION_TOKENS, tokens.length)
    // A token boundary can fall inside a multibyte character.
    for (;;) {
      const text = encoding.decode(tokens.slice(start, end))
      if (input.startsWith(text, offset)) {
        const length = encode(text).length
        if (length <= SECTION_TOKENS) {
          sections.push({ text, length })
          offset += text.length
          break
        }
      }
      if (--end <= start) throw new Error("Invalid token boundary")
    }
    start = end
  }
  return sections
}

class EmbeddingError extends Error {
  constructor(
    category: string,
    readonly transient = false,
    readonly retryAfter = 0,
  ) {
    super(category)
  }
}

async function request(input: string[]) {
  if (!env.OPENROUTER_API_KEY) throw new EmbeddingError("missing_key")
  const openRouter = createOpenRouter({
    apiKey: env.OPENROUTER_API_KEY,
  })
  let result
  try {
    result = await embedMany({
      model: openRouter.textEmbeddingModel(MODEL),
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
      !Array.isArray(vector) ||
      vector.length !== DIMENSIONS ||
      !vector.every(Number.isFinite) ||
      !vector.some(Boolean)
    ) {
      throw new EmbeddingError("invalid_vector")
    }
    vectors[index] = vector
  }
  return vectors
}

async function embed(
  sections: ReturnType<typeof splitInput>,
): Promise<number[]> {
  const sum = new Array<number>(DIMENSIONS).fill(0)
  for (let i = 0; i < sections.length; i += 8) {
    const batch = sections.slice(i, i + 8)
    const vectors = await request(batch.map((section) => section.text))
    if (sections.length === 1) return vectors[0]!
    vectors.forEach((vector, index) => {
      const weight = batch[index]!.length
      vector.forEach((value, j) => {
        sum[j] = sum[j]! + value * weight
      })
    })
  }
  // Normalizing the weighted sum cancels the division by total token count.
  const norm = Math.hypot(...sum)
  if (!norm || !Number.isFinite(norm))
    throw new EmbeddingError("invalid_vector")
  return sum.map((value) => value / norm)
}

export const generate = internalAction({
  args: { id: v.id("noteEmbeddings") },
  returns: v.null(),
  handler: async (ctx, { id }): Promise<null> => {
    const job = await ctx.runQuery(internal.embeddings.load, { id })
    if (!job) return null
    const { attempt, input, noteId } = job
    const start = Date.now()
    const metrics = {
      id,
      noteId,
      model: MODEL,
      version: VERSION,
      attempt,
      tokens: 0,
      sections: 0,
    }
    let result
    try {
      const sections = splitInput(input)
      metrics.tokens = sections.reduce((n, s) => n + s.length, 0)
      metrics.sections = sections.length
      const embedding = await embed(sections)
      result = {
        embedding,
        contentHash: createHash("sha256").update(input).digest("hex"),
      }
    } catch (error) {
      const failure =
        error instanceof EmbeddingError
          ? error
          : new EmbeddingError("processing")
      result = {
        error: failure.message,
        transient: failure.transient,
        retryAfter: failure.retryAfter,
      }
    }
    const outcome = await ctx.runMutation(internal.embeddings.finish, {
      id,
      attempt,
      result,
    })
    console.info({
      ...metrics,
      durationMs: Date.now() - start,
      outcome,
      error: result.error,
    })
    return null
  },
})

// Verify model access before sending any existing notes to the provider.
export const migrate = internalAction({
  args: {},
  returns: v.number(),
  handler: async (ctx): Promise<number> => {
    await request(["Noema embedding migration check"])
    return await ctx.runMutation(internal.embeddings.backfill, {})
  },
})
