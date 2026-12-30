import { cacheName } from "./model-cache"

const input = document.querySelector("input")!
const output = document.querySelector("pre")!
const cancel = document.querySelector<HTMLButtonElement>("#cancel")!
let finish: (() => void) | undefined

function busy(value: boolean) {
  input.disabled = value
  document.querySelectorAll("button").forEach((button) => {
    button.disabled = button === cancel ? !value : value
  })
}

input.onchange = () => {
  const bytes = Array.from(input.files ?? []).reduce(
    (sum, f) => sum + f.size,
    0,
  )
  output.textContent =
    (bytes / 1e6).toFixed(1) + " MB selected. Both checks cache weight shards."
}

async function run(action: string) {
  if (
    !isSecureContext ||
    !("serviceWorker" in navigator) ||
    navigator.serviceWorker.controller ||
    !("locks" in navigator)
  ) {
    output.textContent =
      "Use a secure, isolated browser profile without service workers."
    return
  }
  busy(true)
  try {
    await navigator.locks.request(
      cacheName,
      { ifAvailable: true },
      async (lock) => {
        if (!lock) {
          output.textContent = "Another probe is active."
          return
        }
        if (action === "delete") {
          await caches.delete(cacheName)
          if (await caches.has(cacheName)) throw new Error("Deletion failed")
          output.textContent = "Cached weights deleted."
          return
        }
        const files = Array.from(input.files ?? [])
        if (!files.length) {
          output.textContent = "Choose a model folder first."
          return
        }
        await new Promise<void>((resolve) => {
          const worker = new Worker(
            new URL("./probe.worker.ts", import.meta.url),
            { type: "module" },
          )
          finish = () => {
            worker.terminate()
            finish = undefined
            resolve()
          }
          worker.onmessage = ({ data }) => {
            output.textContent = data.status
            if (data.done) finish?.()
          }
          worker.onerror = (event) => {
            event.preventDefault()
            output.textContent = "Worker failed."
            finish?.()
          }
          worker.postMessage({ files, infer: action === "run" })
        })
      },
    )
  } catch {
    output.textContent = "Operation failed. Check browser permissions."
  } finally {
    busy(false)
  }
}

for (const action of ["inspect", "run", "delete"]) {
  document.getElementById(action)!.onclick = () => void run(action)
}
cancel.onclick = () => {
  finish?.()
  output.textContent = "Cancelled. Use Delete to remove any partial weights."
}
window.addEventListener("pagehide", () => {
  finish?.()
  input.value = ""
  output.textContent = ""
})
