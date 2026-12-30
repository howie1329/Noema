import type { MLCEngineInterface } from "@mlc-ai/web-llm"
import { installModelCache } from "./model-cache"
import { models, modelId, type Command, type Reply } from "./models"

// Keep runtime diagnostics inside the private worker from echoing tokens or errors.
for (const method of [
  "debug",
  "info",
  "log",
  "warn",
  "error",
  "trace",
] as const) {
  console[method] = () => undefined
}
const send = (event: Reply) => postMessage(event)
let engine: MLCEngineInterface | undefined
let active: number | undefined
let cancelled = false
const stopped = () => cancelled
const system = {
  role: "system" as const,
  content: "You are a helpful assistant.",
}

async function load({
  files,
  size,
  inspect,
}: Extract<Command, { type: "load" }>) {
  const { model, base, loaded, reused, libraryHash } = await installModelCache(
    files,
    size,
    (bytes) =>
      send({ type: "progress", text: "Verified " + bytes + " weight bytes" }),
  )
  if (model !== modelId(size)) throw new Error()
  const mlc = await import("@mlc-ai/web-llm")
  const record = mlc.prebuiltAppConfig.model_list.find(
    (r) => r.model_id === model,
  )
  if (!record) throw new Error()
  const appConfig = {
    cacheBackend: "cache" as const,
    model_list: [{ ...record, model: base, model_lib: base + "model.wasm" }],
  }
  if (!(await mlc.hasModelInCache(model, appConfig))) throw new Error()
  if (inspect) {
    send({
      type: "inspected",
      text:
        "WebLLM found " +
        loaded +
        " weight bytes. Reused " +
        reused +
        " bytes.",
    })
    return
  }
  if (libraryHash !== models[size].wasm) throw new Error()
  engine = await mlc.CreateMLCEngine(
    model,
    {
      appConfig,
      logLevel: "SILENT",
      initProgressCallback: ({ progress }) =>
        send({
          type: "progress",
          text: "Preparing model · " + Math.round(progress * 100) + "%",
        }),
    },
    { context_window_size: 2048, sliding_window_size: -1 },
  )
  // Exercise lazy initialization before the composer can accept text.
  await engine.chat.completions.create({
    messages: [{ role: "user", content: "Hi" }],
    max_tokens: 1,
  })
  await engine.resetChat()
  send({ type: "ready", loaded, reused })
}

async function generate({
  messages,
  id,
}: Extract<Command, { type: "generate" }>) {
  if (!engine || active !== undefined) throw new Error()
  const start = performance.now()
  active = id
  cancelled = false
  const turns = [system, ...messages]
  // Both selected Qwen2.5 models use ChatML. Count the complete prompt,
  // including the assistant prefix, before submitting it for generation.
  const prompt =
    turns
      .map((t) => "<|im_start|>" + t.role + "\n" + t.content + "<|im_end|>\n")
      .join("") + "<|im_start|>assistant\n"
  const count = (await engine.tokenize(prompt)).length
  if (count > 2048 - 256) {
    active = undefined
    send({ type: "overflow", id })
    return
  }
  let first = 0,
    last = 0,
    tokens = 0,
    input = count
  if (!stopped()) {
    const stream = await engine.chat.completions.create({
      messages: turns,
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0.3,
      max_tokens: 256,
    })
    for await (const chunk of stream) {
      if (stopped()) engine.interruptGenerate()
      const text = chunk.choices[0]?.delta.content
      if (text && !stopped()) {
        last = performance.now()
        first ||= last
        send({ type: "delta", text, id })
      }
      if (chunk.usage) {
        tokens = chunk.usage.completion_tokens
        input = chunk.usage.prompt_tokens
      }
    }
  }
  await engine.resetChat()
  active = undefined
  if (stopped()) send({ type: "stopped", id })
  else if (!first) throw new Error()
  else
    send({
      type: "done",
      id,
      metrics: {
        prompt: input,
        tokens,
        first: Math.round(first - start),
        rate:
          last > first && tokens > 1
            ? ((tokens - 1) * 1000) / (last - first)
            : 0,
      },
    })
}

async function handle(command: Command) {
  switch (command.type) {
    case "load":
      return load(command)
    case "generate":
      return generate(command)
    case "abort":
      if (active === command.id) {
        cancelled = true
        engine?.interruptGenerate()
      }
      return
    case "reset":
      await engine?.resetChat()
      send({ type: "reset", id: command.id })
  }
}
self.onmessage = ({ data }: { data: Command }) => {
  void handle(data).catch(() =>
    send({
      type: "error",
      text: "Probe failed. Check model files, storage and WebGPU compatibility.",
    }),
  )
}
