import { useEffect, useReducer, useRef, useState } from "react"
import { LocalAI } from "./local-ai"
import { empty, reduce } from "./session"
import { readIndex } from "./model-cache"
import {
  bucket,
  cacheName,
  modelId,
  type DownloadReply,
  type Size,
} from "./models"

type Phase = "choose" | "checking" | "offer" | "loading" | "chat"
type Offer = Extract<DownloadReply, { type: "offer" }>
type Stats = { ms: number; bytes: number; cache: string }
type Job = {
  start?: number
  worker?: Worker
  engine?: LocalAI
  controller?: AbortController
  release?: () => void
}

async function checkGPU() {
  if (!("gpu" in navigator)) return false
  const adapter = await navigator.gpu.requestAdapter()
  if (!adapter?.features.has("shader-f16")) return false
  const device = await adapter.requestDevice({
    requiredFeatures: ["shader-f16"],
  })
  device.destroy()
  return true
}

export function useLocalChat() {
  const [phase, setPhase] = useState<Phase>("choose")
  const [size, setSize] = useState<Size>("1.5")
  const [status, setStatus] = useState("")
  const [offer, setOffer] = useState<Offer>()
  const [stats, setStats] = useState<Stats>()
  const [fraction, setFraction] = useState(0)
  const [gpu, setGPU] = useState<boolean>()
  const [state, dispatch] = useReducer(reduce, empty)
  const [resetting, setResetting] = useState(false)
  const current = useRef<Job | null>(null)
  const generation = useRef<Promise<void> | null>(null)

  function close(text = "") {
    const job = current.current
    current.current = null
    job?.worker?.terminate()
    job?.engine?.dispose()
    job?.release?.()
    generation.current = null
    dispatch({ type: "reset" })
    setResetting(false)
    setPhase("choose")
    setStatus(text)
    setStats(undefined)
    setOffer(undefined)
    setFraction(0)
  }
  useEffect(() => {
    void checkGPU().then(setGPU, () => setGPU(false))
    const hide = () => close()
    window.addEventListener("pagehide", hide)
    return () => {
      window.removeEventListener("pagehide", hide)
      hide()
    }
  }, [])

  function exclusive(action: (job: Job) => Promise<void>) {
    if (current.current) return
    if (
      !isSecureContext ||
      !("locks" in navigator) ||
      !("caches" in window) ||
      !("serviceWorker" in navigator) ||
      navigator.serviceWorker.controller
    ) {
      close(
        "Use a secure browser profile without a controlling service worker.",
      )
      return
    }
    const job: Job = {}
    current.current = job
    setPhase("checking")
    setStatus("Checking local storage…")
    void navigator.locks
      .request(cacheName, { ifAvailable: true }, async (lock) => {
        if (current.current !== job) return
        if (!lock)
          return close("Another tab is using the model. Close it first.")
        const hold = new Promise<void>((resolve) => {
          job.release = resolve
        })
        await action(job)
        await hold
      })
      .catch(() => {
        if (current.current === job)
          close("Could not open local storage or verify the selected files.")
      })
  }

  function load(
    job: Job,
    files: File[],
    inspect: boolean,
    start: number,
    bytes: number,
    cache: string,
  ) {
    if (current.current !== job) return
    setPhase("loading")
    setStatus("Checking model integrity…")
    setFraction(0)
    job.engine = new LocalAI((text) => {
      if (current.current === job) close(text)
    })
    job.engine.load(size, files, inspect, (reply) => {
      if (current.current !== job) return
      if (reply.type === "progress") setStatus(reply.text)
      if (reply.type === "inspected") close(reply.text)
      if (reply.type === "ready") {
        setStats({
          ms: Math.round(performance.now() - start),
          bytes,
          cache:
            cache ||
            (reply.reused === reply.loaded
              ? "Warm"
              : reply.reused
                ? "Partial"
                : "Cold"),
        })
        setStatus("")
        setPhase("chat")
      }
    })
  }
  function manual(files: File[], inspect: boolean) {
    exclusive(async (job) => {
      if ((await readIndex(files)).model !== modelId(size)) {
        if (current.current === job)
          close("Select the model that matches this folder.")
        return
      }
      load(job, files, inspect, performance.now(), 0, "")
    })
  }
  function check() {
    exclusive(async (job) => {
      setStatus("Verifying download size…")
      const worker = new Worker(
        new URL("./download.worker.ts", import.meta.url),
        { type: "module" },
      )
      job.worker = worker

      let cache = ""
      worker.onerror = (e) => {
        e.preventDefault()
        if (current.current === job) close("Download worker unavailable.")
      }
      worker.onmessage = ({ data }: { data: DownloadReply }) => {
        if (current.current !== job) return
        switch (data.type) {
          case "error":
            close(data.text)
            break
          case "offer":
            setOffer(data)
            setPhase("offer")
            cache = data.cache
            setStatus("")
            break
          case "progress": {
            const elapsed = Math.max(1, (performance.now() - job.start!) / 1000)
            setStatus(
              (data.bytes / 1e6).toFixed(1) +
                " MB received · " +
                (data.bytes / 1e6 / elapsed).toFixed(1) +
                " MB/s",
            )
            setFraction(Math.min(1, data.bytes / Math.max(1, data.total)))
            break
          }
          case "files":
            worker.terminate()
            job.worker = undefined
            load(job, data.files, false, job.start!, data.bytes, cache)
        }
      }
      worker.postMessage(size)
    })
  }
  function download() {
    setPhase("loading")
    setStatus("Downloading model files…")
    if (current.current) {
      current.current.start = performance.now()
      current.current.worker?.postMessage("download")
    }
  }
  function remove() {
    if (
      !confirm(
        "Delete the selected model’s cached weights and clear this conversation?",
      )
    )
      return
    async function purge(job: Job) {
      try {
        setStatus("Deleting cached weights…")
        for (const key of [bucket(size), cacheName]) {
          await caches.delete(key)
          if (await caches.has(key)) throw new Error()
        }
        if (current.current === job) close("Cached weights deleted.")
      } catch {
        if (current.current === job)
          close("Could not delete weights. Check browser storage permissions.")
      }
    }
    // Transfer the session's exclusive lock until deletion finishes. Requesting
    // another lock synchronously would race our own pending release.
    const session = current.current
    if (!session) return exclusive(purge)
    const deletion: Job = { release: session.release }
    session.release = undefined
    close()
    current.current = deletion
    setPhase("checking")
    void purge(deletion)
  }
  function submit() {
    const job = current.current
    const engine = job?.engine
    if (!engine || generation.current || resetting || !state.draft.trim())
      return
    const controller = new AbortController()
    job.controller = controller
    const next = reduce(state, { type: "start" })
    dispatch({ type: "start" })
    async function stream() {
      try {
        const iterator = engine!.chat(next.turns, controller.signal)
        while (current.current === job) {
          const chunk = await iterator.next()
          if (current.current !== job) return
          if (chunk.done) {
            dispatch(
              chunk.value
                ? { type: "complete", metrics: chunk.value }
                : { type: "stop" },
            )
            break
          }
          dispatch({ type: "delta", text: chunk.value })
        }
      } catch (error) {
        if (current.current !== job) return
        if (error instanceof RangeError) dispatch({ type: "overflow" })
        else close("Generation failed. Restart the model.")
      } finally {
        if (current.current === job) {
          generation.current = null
          job!.controller = undefined
        }
      }
    }
    generation.current = stream()
  }
  async function reset() {
    const job = current.current
    if (!job?.engine || resetting) return
    setResetting(true)
    job.controller?.abort()
    dispatch({ type: "reset" })
    await generation.current
    if (current.current !== job) return
    await job.engine.reset()
    if (current.current === job) setResetting(false)
  }
  function choose() {
    if (
      (state.turns.length || state.draft) &&
      !confirm("Changing models clears this conversation. Continue?")
    )
      return
    close()
  }
  return {
    phase,
    size,
    setSize,
    state,
    dispatch,
    status,
    stats,
    offer,
    fraction,
    gpu,
    check,
    download,
    manual,
    remove,
    reset,
    resetting,
    choose,
    submit,
    stop: () => current.current?.controller?.abort(),
    cancel: () => close("Cancelled. Verified shards can be reused or deleted."),
  }
}
