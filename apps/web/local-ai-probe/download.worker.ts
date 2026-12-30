import {
  bucket,
  modelId,
  models,
  weightKey,
  type DownloadReply,
  type Size,
} from "./models"
import { digest, type Asset } from "./model-cache"

type Entry = {
  rfilename: string
  size: number
  blobId: string
  lfs?: { sha256: string }
}
const send = (event: DownloadReply) => postMessage(event)
const options: RequestInit = {
  cache: "no-store",
  credentials: "omit",
  referrerPolicy: "no-referrer",
}
const libraryRoot =
  "https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/web-llm-models/v0_2_87/base/"
const fail = (text: string) => send({ type: "error", text })

async function offer(size: Size) {
  const model = modelId(size)
  const hub = "https://huggingface.co/"
  const repo = "mlc-ai/" + model
  // Resolve once per consent. Every subsequent file uses this immutable revision.
  const res = await fetch(hub + "api/models/" + repo + "?blobs=true", options)
  if (!res.ok) throw new Error()
  const { sha, siblings } = (await res.json()) as {
    sha: string
    siblings: Entry[]
  }
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error()
  const required = ["mlc-chat-config.json", "tokenizer.json"]
  const manifest =
    siblings.find((e) => e.rfilename === "tensor-cache.json") ??
    siblings.find((e) => e.rfilename === "ndarray-cache.json")
  if (!manifest) throw new Error()
  const shards = siblings.filter((e) =>
    /^params_shard_?\d+\.bin$/.test(e.rfilename),
  )
  const entries = [
    manifest,
    ...required.map((name) => siblings.find((e) => e.rfilename === name)),
    ...shards,
  ]
  if (
    !shards.length ||
    entries.some((e) => !e || !Number.isSafeInteger(e.size) || e.size <= 0) ||
    shards.some((e) => !/^[0-9a-f]{64}$/.test(e.lfs?.sha256 ?? ""))
  )
    throw new Error()
  const wasmUrl =
    libraryRoot + "Qwen2-" + size + "B-Instruct-q4f16_1_cs1k-webgpu.wasm"
  const wasmSize = models[size].wasmBytes
  const disk = await caches.open(bucket(size))
  const keys = new Set((await disk.keys()).map((k) => k.url))
  const total = entries.reduce((n, e) => n + e!.size, wasmSize)
  const remaining =
    total -
    shards.reduce(
      (n, e) => n + (keys.has(weightKey(e.lfs!.sha256)) ? e.size : 0),
      0,
    )
  const { quota, usage } = await navigator.storage.estimate()
  if (quota && quota - (usage ?? 0) < remaining)
    return fail("Insufficient browser storage. Delete a model or free space.")
  const cache =
    remaining === total
      ? "Cold"
      : shards.every((e) => keys.has(weightKey(e.lfs!.sha256)))
        ? "Warm"
        : "Partial"
  send({ type: "offer", size, total, remaining, revision: sha, cache })

  async function download() {
    const assets: Asset[] = []
    const files: File[] = []
    let bytes = 0
    async function get(url: string) {
      const response = await fetch(url, options)
      if (!response.ok) throw new Error()
      const buffer = await response.arrayBuffer()
      bytes += buffer.byteLength
      send({ type: "progress", bytes, total: remaining })
      return buffer
    }
    const wasm = await get(wasmUrl)
    if ((await digest(wasm)) !== models[size].wasm) throw new Error()
    assets.push({
      name: "model.wasm",
      size: wasm.byteLength,
      sha256: models[size].wasm,
    })
    files.push(new File([wasm], "model.wasm"))
    for (const entry of entries as Entry[]) {
      const name = entry === manifest ? "tensor-cache.json" : entry.rfilename
      const weight = name.endsWith(".bin")
      const hash = entry.lfs?.sha256
      if (weight && hash) {
        const cached = await disk.match(weightKey(hash))
        if (cached) {
          if ((await digest(await cached.arrayBuffer())) !== hash) {
            await disk.delete(weightKey(hash))
            return fail("Damaged shard removed. Check the download again.")
          }
          assets.push({ name, sha256: hash, size: entry.size })
          continue
        }
      }
      const buffer = await get(
        hub + repo + "/resolve/" + sha + "/" + entry.rfilename,
      )
      if (buffer.byteLength !== entry.size) throw new Error()
      const sha256 = await digest(buffer)
      if (hash) {
        if (hash !== sha256) throw new Error()
      } else {
        // Small Git blobs have a Git object ID instead of an LFS SHA-256.
        const blob = await new Blob([
          "blob " + entry.size + "\0",
          buffer,
        ]).arrayBuffer()
        const id = await crypto.subtle.digest("SHA-1", blob)
        if (
          Array.from(new Uint8Array(id), (n) =>
            n.toString(16).padStart(2, "0"),
          ).join("") !== entry.blobId
        )
          throw new Error()
      }
      if (entry === manifest) {
        const { records } = JSON.parse(new TextDecoder().decode(buffer)) as {
          records: { dataPath: string; nbytes: number }[]
        }
        const expected = new Map(records.map((r) => [r.dataPath, r.nbytes]))
        if (
          expected.size !== shards.length ||
          records.length !== shards.length ||
          shards.some((s) => expected.get(s.rfilename) !== s.size)
        )
          throw new Error()
      }
      if (weight) await disk.put(weightKey(sha256), new Response(buffer))
      else files.push(new File([buffer], name))
      assets.push({ name, size: entry.size, sha256 })
    }
    files.push(new File([JSON.stringify({ model, assets })], "probe.json"))
    send({ type: "files", files, bytes })
  }
  self.onmessage = () => {
    self.onmessage = null
    void download().catch(() =>
      fail(
        "Download or verification failed. Retry or use a trusted local folder.",
      ),
    )
  }
}
self.onmessage = ({ data }: { data: unknown }) => {
  self.onmessage = null
  if (data === "1.5" || data === "0.5")
    void offer(data).catch(() =>
      fail(
        "Could not verify model sizes. Check your connection or use a local folder.",
      ),
    )
}
