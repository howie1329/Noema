export const models = {
  "1.5": {
    license: "Apache-2.0",
    wasmBytes: 6225379,
    estimate: "~1 GB",
    vram: 1630,
    wasm: "155ef7359c859f7d646f4c5adc548d779475da3e3196701c7a9d4b82827559a8",
  },
  "0.5": {
    license: "Apache-2.0",
    wasmBytes: 5742843,
    estimate: "~400 MB",
    vram: 945,
    wasm: "2a203aa9280044fd4b6d279c2c8bf3ef11e9e450435b973ef494e5d461e4f2dd",
  },
}
export type Size = keyof typeof models
export const modelId = (size: Size) =>
  "Qwen2.5-" + size + "B-Instruct-q4f16_1-MLC"
export const cacheName = "noema-local-probe-weights-v1"
export const bucket = (size: Size) => cacheName + "-" + size
export const weightKey = (hash: string) => location.origin + "/weights/" + hash
export type Turn = { role: "user" | "assistant"; content: string }
export type Metrics = {
  prompt: number
  tokens: number
  first: number
  rate: number
}
export type Command =
  | { type: "load"; files: File[]; inspect: boolean; size: Size }
  | { type: "generate"; id: number; messages: Turn[] }
  | { type: "abort" | "reset"; id: number }
export type Reply =
  | { type: "progress" | "error" | "inspected"; text: string }
  | { type: "ready"; loaded: number; reused: number }
  | { type: "delta"; id: number; text: string }
  | { type: "done"; id: number; metrics: Metrics }
  | { type: "reset" | "overflow" | "stopped"; id: number }
export type DownloadReply =
  | {
      type: "offer"
      size: Size
      total: number
      remaining: number
      cache: string
      revision: string
    }
  | { type: "progress"; bytes: number; total: number }
  | { type: "files"; files: File[]; bytes: number }
  | { type: "error"; text: string }
