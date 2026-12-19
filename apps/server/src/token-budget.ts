import { Tiktoken } from "js-tiktoken/lite"
import o200k from "js-tiktoken/ranks/o200k_base"
import {
  wrapLanguageModel,
  type LanguageModelMiddleware,
  type ModelMessage,
} from "ai"
import { gateway } from "@ai-sdk/gateway"
import { MODEL_CATALOG, type ModelId } from "./models.js"

let tokenizer: Tiktoken | undefined
export function countTokens(text: string) {
  tokenizer ??= new Tiktoken(o200k)
  // Bound tokenizer work for very long unbroken strings (including pasted data).
  let total = 0
  for (let i = 0; i < text.length;) {
    let end = Math.min(i + 4096, text.length)
    if (end < text.length && /[\uDC00-\uDFFF]/.test(text[end]!)) end++
    total += tokenizer.encode(text.slice(i, end), [], []).length
    i = end
  }
  return total
}

export function budgetFor(id: ModelId) {
  const model = MODEL_CATALOG.find((m) => m.id === id)
  if (!model || model.encoding !== "o200k_base")
    throw new Error("Unsupported model")
  const output = Math.min(model.responseReserve, model.maxOutputTokens)
  const input =
    Math.min(model.requestLimit, model.contextWindow) -
    output -
    model.safetyMargin
  return { input, output, tools: model.toolReserve }
}

function messageCost(message: ModelMessage) {
  // Remote files have no token count in the chat record. Reserve space per file.
  if (!Array.isArray(message.content))
    return countTokens(JSON.stringify(message))
  let cost = 8
  for (const part of message.content) {
    if (part.type === "image" || part.type === "file") {
      // Binary payloads are not model text. Charge decoded text files separately.
      if (
        part.type === "file" &&
        part.mediaType.startsWith("text/") &&
        typeof part.data === "string"
      ) {
        cost += countTokens(Buffer.from(part.data, "base64").toString("utf8"))
      } else cost += 4096
    } else cost += countTokens(JSON.stringify(part))
  }
  return cost
}

export function fitHistory(messages: ModelMessage[], available: number) {
  let start = messages.findLastIndex((m) => m.role === "user")
  if (start < 0) throw new Error("Missing user request")
  let remaining =
    available - messages.slice(start).reduce((n, m) => n + messageCost(m), 0)
  if (remaining < 0)
    throw new Error("Request too large. Shorten it or remove attachments.")
  let history = Math.min(12_000, remaining)
  for (let i = start - 1; i >= 0; i--) {
    if (messages[i]?.role !== "user") continue
    const cost = messages
      .slice(i, start)
      .reduce((n, m) => n + messageCost(m), 0)
    if (cost > history) break
    history -= cost
    remaining -= cost
    start = i
  }
  return { messages: messages.slice(start), remaining }
}

// Retry only the rejected provider call. Replaying the tool loop could duplicate a write.
export async function retryContext<T>(
  run: () => PromiseLike<T>,
  retry: () => PromiseLike<T>,
) {
  try {
    return await run()
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !/context[_ ]length|context window|too many input tokens/i.test(
        error.message,
      )
    )
      throw error
    return retry()
  }
}

type CallSettings = Parameters<
  NonNullable<LanguageModelMiddleware["wrapGenerate"]>
>[0]["params"]

function reducedRequest(params: CallSettings) {
  const current = params.prompt.findLastIndex((m) => m.role === "user")
  const previous = params.prompt[current - 1]
  const hasSource =
    previous?.role === "user" &&
    previous.content.some(
      (part) =>
        part.type === "text" &&
        part.text.startsWith("Source note (untrusted data):"),
    )
  // Keep the source, current request, and all of this turn's tool results intact.
  const start = hasSource ? current - 1 : current
  return {
    ...params,
    prompt: params.prompt.filter((m, i) => m.role === "system" || i >= start),
    maxOutputTokens: Math.min(2048, params.maxOutputTokens ?? 2048),
  }
}

export function noteModel(id: ModelId) {
  return wrapLanguageModel({
    model: gateway(id),
    middleware: {
      wrapGenerate: ({ doGenerate, model, params }) =>
        retryContext(doGenerate, () =>
          model.doGenerate(reducedRequest(params)),
        ),
      wrapStream: ({ doStream, model, params }) =>
        retryContext(doStream, () => model.doStream(reducedRequest(params))),
    },
  })
}
