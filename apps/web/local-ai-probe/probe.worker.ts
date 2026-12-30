import { installModelCache } from "./model-cache"

async function probe(files: File[], infer: boolean) {
  const start = performance.now()
  const { model, base, loaded, reused, libraryHash } = await installModelCache(
    files,
    (bytes) => postMessage({ status: "Verified " + bytes + " weight bytes" }),
  )
  const mlc = await import("@mlc-ai/web-llm")
  const record = mlc.prebuiltAppConfig.model_list.find(
    (r) => r.model_id === model,
  )
  if (!record) throw new Error("Model unavailable")
  const appConfig = {
    cacheBackend: "cache" as const,
    model_list: [{ ...record, model: base, model_lib: base + "model.wasm" }],
  }
  if (!(await mlc.hasModelInCache(model, appConfig)))
    throw new Error("Incomplete cache")
  const summary =
    "WebLLM found " + loaded + " weight bytes. Reused " + reused + " bytes."
  if (!infer) return summary
  // Pin executable bytes independently of the user-supplied index.
  const expected = model.startsWith("Qwen2.5-1.5B")
    ? "155ef7359c859f7d646f4c5adc548d779475da3e3196701c7a9d4b82827559a8"
    : "2a203aa9280044fd4b6d279c2c8bf3ef11e9e450435b973ef494e5d461e4f2dd"
  if (libraryHash !== expected) throw new Error("Unexpected library")
  const adapter =
    "gpu" in navigator ? await navigator.gpu.requestAdapter() : null
  if (!adapter?.features.has("shader-f16"))
    return summary + "\nWebGPU with shader-f16 unavailable."
  const engine = await mlc.CreateMLCEngine(
    model,
    {
      appConfig,
      logLevel: "SILENT",
      initProgressCallback: ({ progress }) =>
        postMessage({ status: "Loading " + Math.round(progress * 100) + "%" }),
    },
    { context_window_size: 2048 },
  )
  const ready = performance.now()
  let first = 0
  let tokens = 0
  let answer = ""
  const stream = await engine.chat.completions.create({
    messages: [
      {
        role: "user",
        content: "Give a three-word title for a note about planting tomatoes.",
      },
    ],
    stream: true,
    stream_options: { include_usage: true },
    temperature: 0,
    max_tokens: 32,
  })
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta.content
    if (delta) {
      first ||= performance.now()
      answer += delta
      postMessage({ status: answer })
    }
    if (chunk.usage) tokens = chunk.usage.completion_tokens
  }
  const end = performance.now()
  await engine.unload()
  if (!first) throw new Error("Empty response")
  const speed =
    tokens > 1 && end > first
      ? (((tokens - 1) * 1000) / (end - first)).toFixed(1)
      : "unknown"
  return [
    summary,
    answer,
    "Load " +
      Math.round(ready - start) +
      " ms · First token " +
      Math.round(first - ready) +
      " ms · Approx. tokens/s " +
      speed,
  ].join("\n")
}

self.onmessage = ({ data }) => {
  void probe(data.files, data.infer).then(
    (status) => postMessage({ status, done: true }),
    () =>
      postMessage({
        status: "Probe failed. Check model files, quota and GPU compatibility.",
        done: true,
      }),
  )
}
