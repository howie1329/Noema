"use node"

import { job, sections, version } from "./lib/memory_sections"
import { createHash } from "node:crypto"
import { EmbeddingError, request } from "./lib/embedding_provider"
import { v } from "convex/values"
import { Tiktoken } from "js-tiktoken/lite"
import cl100k from "js-tiktoken/ranks/cl100k_base"
import { internal } from "./_generated/api"
import { internalAction } from "./_generated/server"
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

async function embed(
  sections: ReturnType<typeof splitInput>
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

export const exchange = internalAction({
  args: { id: v.id("chatEmbeddings") },
  returns: v.null(),
  handler: async (ctx, { id }): Promise<null> => {
    const input = await ctx.runQuery(internal.embeddings.loadExchange, { id })
    if (!input) return null
    let embedding: number[] | undefined
    try {
      embedding = await embed(splitInput(input))
    } catch (error) {
      console.warn({
        event: "chat_embedding_failed",
        id,
        reason: error instanceof EmbeddingError ? error.name : "provider_error",
      })
    }
    await ctx.runMutation(internal.embeddings.finishExchange, { id, embedding })
    return null
  },
})

export const indexMemory = internalAction({
  args: { ...job, attempt: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { attempt = 0, ...args }): Promise<null> => {
    const doc = await ctx.runQuery(internal.memoryIndex.load, args)
    if (!doc) return null
    const known = new Set(doc.hashes)
    const parts = sections(doc.body).map((part) => {
      const input =
        part.heading + "\n" + doc.body.slice(part.start, part.end).trim()
      const hash = createHash("sha256")
        .update(version + "\n" + input)
        .digest("hex")
      return { ...part, input, hash }
    })
    const missing = parts.filter((p) => !known.has(p.hash))
    const vectors = new Map<string, number[]>()
    try {
      for (let i = 0; i < missing.length; i += 8) {
        if (!(await ctx.runQuery(internal.memoryIndex.pending, args)))
          return null
        const batch = missing.slice(i, i + 8)
        const result = await request(batch.map((p) => p.input))
        batch.forEach((p, j) => vectors.set(p.hash, result[j]!))
      }
    } catch (error) {
      if (error instanceof EmbeddingError && error.transient && attempt < 2)
        await ctx.scheduler.runAfter(
          Math.min(120000, Math.max(error.retryAfter, 5000 * 2 ** attempt)),
          internal.generateEmbedding.indexMemory,
          { ...args, attempt: attempt + 1 }
        )
      console.warn("Memory embedding failed", { attempt })
      return null
    }
    await ctx.runMutation(internal.memoryIndex.publish, {
      ...args,
      parts: parts.map(({ start, end, heading, hash }) => ({
        start,
        end,
        heading,
        hash,
        embedding: vectors.get(hash),
      })),
    })
    console.info("Memory indexed", {
      sections: parts.length,
      embedded: missing.length,
    })
    return null
  },
})

// Check provider access and ranking before scheduling any existing memory.
export const migrateMemory = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx): Promise<null> => {
    const [query, related, unrelated] = await request([
      "Which database stores project records?",
      "We persist application data in Convex.",
      "The preferred shirt color is blue.",
    ])
    const score = (vector: number[]) =>
      vector.reduce((sum, n, i) => sum + n * query![i]!, 0)
    if (score(related!) <= score(unrelated!))
      throw new Error("Memory ranking check failed")
    await ctx.runMutation(internal.memoryIndex.rebuild, {})
    return null
  },
})
