export const cacheName = "noema-local-probe-weights-v1"

export async function digest(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", bytes)
  return Array.from(new Uint8Array(hash), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("")
}

export type Asset = { name: string; sha256: string; size: number }

export async function readIndex(files: File[]) {
  const index = files.find((f) => f.name === "probe.json")
  if (!index) throw new Error("Missing index")
  const { model, assets } = JSON.parse(await index.text()) as {
    model: string
    assets: Asset[]
  }
  if (!/^Qwen2\.5-(0\.5|1\.5)B-Instruct-q4f16_1-MLC$/.test(model))
    throw new Error("Unknown model")
  const names = new Set<string>()
  for (const asset of assets) {
    if (
      names.has(asset.name) ||
      !/^(params_shard_?\d+\.bin|tokenizer\.json|tensor-cache\.json|mlc-chat-config\.json|model\.wasm)$/.test(
        asset.name,
      ) ||
      !/^[a-f0-9]{64}$/.test(asset.sha256) ||
      !Number.isSafeInteger(asset.size) ||
      asset.size <= 0
    )
      throw new Error("Invalid index")
    names.add(asset.name)
  }
  return { model, assets }
}

// Only inside a fresh dedicated worker. WebLLM 0.2.89 uses these four Cache
// methods. Unknown paths fail closed, including when upgrading the runtime.
export async function installModelCache(
  files: File[],
  progress: (bytes: number) => void,
) {
  if (typeof document !== "undefined") throw new Error("Worker required")
  const { model, assets } = await readIndex(files)
  const disk = await caches.open(cacheName)
  const base = new URL("/resolve/local/", location.origin).href
  const memory = new Map<string, ArrayBuffer>()
  const weights = new Map<string, string>()
  const byName = new Map(files.map((file) => [file.name, file]))
  let loaded = 0
  let reused = 0

  async function read(asset: Asset) {
    const file = byName.get(asset.name)
    if (!file || file.size !== asset.size) throw new Error("Missing file")
    const bytes = await file.arrayBuffer()
    if ((await digest(bytes)) !== asset.sha256)
      throw new Error("Integrity failure")
    return bytes
  }

  for (const asset of assets) {
    if (!asset.name.endsWith(".bin"))
      memory.set(base + asset.name, await read(asset))
  }
  const manifest = memory.get(base + "tensor-cache.json")
  if (!manifest) throw new Error("Missing manifest")
  const { records } = JSON.parse(new TextDecoder().decode(manifest)) as {
    records: { dataPath: string; nbytes: number }[]
  }
  if (!records.length) throw new Error("Empty manifest")
  for (const { dataPath, nbytes } of records) {
    const asset = assets.find((a) => a.name === dataPath)
    if (
      !asset ||
      !asset.name.endsWith(".bin") ||
      nbytes !== asset.size ||
      weights.has(base + dataPath)
    )
      throw new Error("Invalid shard")
    const key = location.origin + "/weights/" + asset.sha256
    const cached = await disk.match(key)
    if (cached && (await digest(await cached.arrayBuffer())) === asset.sha256) {
      reused += nbytes
    } else {
      await disk.put(key, new Response(await read(asset)))
    }
    weights.set(base + dataPath, key)
    loaded += nbytes
    progress(loaded)
  }

  const view = {
    keys: async () =>
      [...memory.keys(), ...weights.keys()].map((url) => new Request(url)),
    async match(request: Request) {
      const key = weights.get(request.url)
      if (key) return disk.match(key)
      const bytes = memory.get(request.url)
      return bytes ? new Response(bytes) : undefined
    },
    add() {
      throw new Error("Network disabled")
    },
    delete() {
      throw new Error("Use explicit purge")
    },
  }
  Object.defineProperty(globalThis, "caches", {
    value: {
      open(scope: string) {
        if (!["webllm/model", "webllm/config", "webllm/wasm"].includes(scope))
          throw new Error("Unknown scope")
        return view
      },
    },
  })
  const wasm = memory.get(base + "model.wasm")
  if (!wasm) throw new Error("Missing library")
  return { model, base, loaded, reused, libraryHash: await digest(wasm) }
}
