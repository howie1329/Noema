import { createRoot } from "react-dom/client"
import { useEffect, useRef, useState } from "react"
import {
  ArrowUp,
  Check,
  ChevronDown,
  Download,
  HardDrive,
  LockKeyhole,
  Monitor,
  Plus,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react"
import { ChatMarkdown } from "./Markdown"
import { models, type Size } from "./models"
import { useLocalChat } from "./useLocalChat"

type Chat = ReturnType<typeof useLocalChat>
const mb = (n: number) => (n / 1e6).toFixed(1) + " MB"

function Setup({ chat: c }: { chat: Chat }) {
  const [files, setFiles] = useState<File[]>([])
  const choosing = c.phase === "choose"
  const offer = c.phase === "offer" ? c.offer : undefined
  return (
    <main className="setup">
      <div className="emblem">
        <LockKeyhole size={25} />
      </div>
      <h1>Private chat</h1>
      <p className="intro">
        Runs on your device. Messages disappear when you refresh or close this
        tab.
      </p>
      <section className="panel">
        <div className="row">
          <strong>Choose a model</strong>
          <span className="caption">Qwen 2.5 Instruct</span>
        </div>
        {(["1.5", "0.5"] as Size[]).map((size) => (
          <button
            className="model"
            key={size}
            disabled={!choosing}
            aria-pressed={c.size === size}
            onClick={() => {
              c.setSize(size)
              setFiles([])
            }}
          >
            <span className="radio">
              {c.size === size && <Check size={13} />}
            </span>
            <span className="grow">
              <strong>{size}B</strong>{" "}
              {size === "1.5" && <small>Recommended</small>}
              <span className="caption">
                {size === "1.5"
                  ? "Better for conversation"
                  : "Lower memory use"}{" "}
                · {models[size].vram} MB GPU estimate
              </span>
            </span>
            <span className="caption">{models[size].estimate}</span>
          </button>
        ))}
        {choosing && (
          <>
            <p className="caption">
              {c.gpu === false
                ? "WebGPU with shader-f16 is unavailable. Try desktop Chrome or Edge with hardware acceleration enabled."
                : c.gpu
                  ? "Check the exact size before downloading. Only model weights are cached."
                  : "Checking WebGPU…"}
            </p>
            <button
              className="primary wide"
              disabled={!c.gpu}
              onClick={c.check}
            >
              <Download size={17} />
              Check download size
            </button>
          </>
        )}
        {offer && (
          <>
            <p>
              <strong>{mb(offer.remaining)} to download</strong> ·{" "}
              {mb(offer.total)} total
            </p>
            <p className="caption">
              From Hugging Face and GitHub · {models[c.size].license} · Revision{" "}
              {offer.revision.slice(0, 8)}. Only weights stay cached. Support
              files reload each visit.
            </p>
            <button className="primary wide" onClick={c.download}>
              Download &amp; start
            </button>
          </>
        )}
        {!choosing && !offer && (
          <progress
            aria-label="Loading"
            value={c.fraction || undefined}
            max={1}
          />
        )}
        <output role="status">{c.status}</output>
        {!choosing && (
          <button className="wide subtle" id="cancel" onClick={c.cancel}>
            Cancel
          </button>
        )}
        {choosing && (
          <details>
            <summary>
              <HardDrive size={15} />
              Local model files
              <ChevronDown size={15} />
            </summary>
            <p className="caption">
              Choose a trusted folder prepared with probe.json to load without
              downloading.
            </p>
            <input
              key={c.size}
              type="file"
              aria-label="Model folder"
              {...{ webkitdirectory: "" }}
              multiple
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
            <div className="actions">
              <button
                id="inspect"
                disabled={!files.length}
                onClick={() => c.manual(files, true)}
              >
                Check cache only
              </button>
              <button
                disabled={!files.length || !c.gpu}
                onClick={() => c.manual(files, false)}
              >
                Load folder
              </button>
            </div>
          </details>
        )}
      </section>
      {choosing && (
        <button className="subtle" id="delete" onClick={c.remove}>
          <Trash2 size={14} />
          Delete cached {c.size}B weights
        </button>
      )}
    </main>
  )
}

function Thread({ chat: c }: { chat: Chat }) {
  const { turns, pending, draft, metrics, warning } = c.state
  const busy = pending !== null
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const stick = useRef(true)
  useEffect(() => {
    if (log.current && stick.current)
      log.current.scrollTop = log.current.scrollHeight
  }, [turns, pending])
  useEffect(() => {
    if (!busy && !c.resetting) input.current?.focus()
  }, [busy, c.resetting])
  const submit = () => {
    stick.current = true
    c.submit()
  }
  return (
    <main className="chat">
      <div
        className="thread"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 90
        }}
      >
        <div className="column">
          {!turns.length && (
            <div className="empty">
              <Sparkles size={30} />
              <h1>What’s on your mind?</h1>
              <p className="intro">This conversation stays in this tab.</p>
            </div>
          )}
          {turns.map((turn, i) =>
            turn.role === "user" ? (
              <div className="bubble" key={i}>
                {turn.content}
              </div>
            ) : (
              <ChatMarkdown key={i} text={turn.content} />
            ),
          )}
          {busy &&
            (pending ? (
              <div className="partial">{pending}</div>
            ) : (
              <div className="thinking">Thinking…</div>
            ))}
        </div>
      </div>
      <section className="column bottom">
        {warning && <p role="alert">{warning}</p>}
        <div className="composer">
          <textarea
            ref={input}
            aria-label="Message"
            rows={2}
            maxLength={10000}
            value={draft}
            placeholder="Ask anything…"
            readOnly={busy || c.resetting}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            translate="no"
            onChange={(e) =>
              c.dispatch({ type: "draft", text: e.target.value })
            }
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault()
                if (!busy) submit()
              }
            }}
          />
          {busy ? (
            <button className="primary send" aria-label="Stop" onClick={c.stop}>
              <Square size={15} fill="currentColor" />
            </button>
          ) : (
            <button
              className="primary send"
              disabled={!draft.trim() || c.resetting}
              aria-label="Send"
              onClick={submit}
            >
              <ArrowUp size={19} />
            </button>
          )}
        </div>
        <details className="diagnostics">
          <summary>
            <Monitor size={14} />
            {metrics
              ? (metrics.rate ? metrics.rate.toFixed(1) + " tok/s · " : "") +
                metrics.first +
                " ms · " +
                (metrics.prompt + metrics.tokens) +
                "/2048 tokens"
              : "Model diagnostics"}
            <ChevronDown size={14} />
          </summary>
          <p>
            WebGPU · shader-f16 · {c.stats?.cache} cache · Downloaded{" "}
            {mb(c.stats?.bytes ?? 0)} · Load {c.stats?.ms} ms
          </p>
          {metrics && (
            <p>
              {metrics.prompt} prompt tokens · {metrics.tokens} generated ·{" "}
              {metrics.first} ms to first token
            </p>
          )}
          <button onClick={c.remove}>
            <Trash2 size={14} />
            Delete model
          </button>
        </details>
        <p className="privacy">
          <ShieldCheck size={14} />
          Private · Runs on your device. No chat history is saved.
        </p>
      </section>
    </main>
  )
}
function App() {
  const chat = useLocalChat()
  const active = chat.phase === "chat"
  return (
    <>
      <header>
        <div className="brand">Noema</div>
        <span className="divider" />
        <span className="label">
          <LockKeyhole size={14} />
          Private chat
        </span>
        {active && (
          <div className="actions">
            <button className="subtle" onClick={chat.choose}>
              Qwen 2.5 {chat.size}B<ChevronDown size={14} />
            </button>
            <button disabled={chat.resetting} onClick={() => void chat.reset()}>
              <Plus size={16} />
              New chat
            </button>
          </div>
        )}
      </header>
      {active ? <Thread chat={chat} /> : <Setup chat={chat} />}
    </>
  )
}
const container = document.getElementById("root")!
let root = createRoot(container)
root.render(<App />)
// Remove the DOM as well as React state before entering the back/forward cache.
window.addEventListener("pagehide", () => root.unmount())
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    root = createRoot(container)
    root.render(<App />)
  }
})
