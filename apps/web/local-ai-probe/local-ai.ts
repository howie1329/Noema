import type { Command, Reply, Turn, Metrics, Size } from "./models"

// One engine per loaded session. Only one request can own its stream.
export class LocalAI {
  private worker = new Worker(new URL("./model.worker.ts", import.meta.url), {
    type: "module",
  })
  private sequence = 0
  private finish?: () => void
  private timer?: number
  private send(command: Command) {
    this.worker.postMessage(command)
  }
  constructor(private failure: (message: string) => void) {
    this.worker.onerror = (e) => {
      e.preventDefault()
      this.failure("Inference worker failed. Please reload the model.")
    }
  }
  load(
    size: Size,
    files: File[],
    inspect: boolean,
    notify: (reply: Reply) => void,
  ) {
    this.worker.onmessage = ({ data }: { data: Reply }) => {
      if (data.type === "error") this.failure(data.text)
      else notify(data)
    }
    this.send({ type: "load", size, files, inspect })
  }
  async *chat(
    messages: Turn[],
    signal: AbortSignal,
  ): AsyncGenerator<string, Metrics | null> {
    const id = ++this.sequence
    const queue: Reply[] = []
    let wake: (() => void) | undefined
    const session = { disposed: false }
    this.finish = () => {
      session.disposed = true
      wake?.()
    }
    const abort = () => {
      this.send({ type: "abort", id })
      this.timer = window.setTimeout(
        () => this.failure("Stop timed out. Model unloaded."),
        5000,
      )
    }
    signal.addEventListener("abort", abort, { once: true })
    this.worker.onmessage = ({ data }: { data: Reply }) => {
      if (data.type === "error") {
        this.failure(data.text)
        return
      }
      if ("id" in data && data.id === id) {
        queue.push(data)
        wake?.()
      }
    }
    try {
      this.send({ type: "generate", id, messages })
      while (!session.disposed) {
        if (!queue.length)
          await new Promise<void>((resolve) => {
            wake = resolve
          })
        const event = queue.shift()
        if (event?.type === "delta" && !signal.aborted) yield event.text
        if (event?.type === "done") return signal.aborted ? null : event.metrics
        if (event?.type === "stopped") return null
        if (event?.type === "overflow") throw new RangeError()
      }
      return null
    } finally {
      clearTimeout(this.timer)
      signal.removeEventListener("abort", abort)
      this.finish = undefined
    }
  }
  reset() {
    const id = ++this.sequence
    return new Promise<void>((resolve) => {
      this.worker.onmessage = ({ data }: { data: Reply }) => {
        if (data.type === "reset" && data.id === id) resolve()
        if (data.type === "error") this.failure(data.text)
      }
      this.send({ type: "reset", id })
    })
  }
  dispose() {
    clearTimeout(this.timer)
    this.finish?.()
    this.worker.terminate()
  }
}
