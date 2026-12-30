# Local AI mode · feasibility and pilot plan

**Go with conditions for an owner-only experiment. Hold automatic features.** Test WebLLM in a dedicated browser worker with Qwen2.5 1.5B Instruct and offer 0.5B as a separate, explicitly chosen download. Start with desktop Chrome and Edge. The first decision is whether even the owner's machines can deliver a useful short conversation without disrupting editing. If privacy, deletion or responsiveness fails, stop. If chat quality fails, evaluate constrained labels separately before abandoning local inference.

No per-token bill or cloud quota use. Users still pay in bandwidth, storage, memory and battery. Hosting a 1 GB artifact for 1,000 cold installs means roughly 1 TB of egress. The pilot unlocks **only Private Chat**. It reads no notes.

Research snapshot, 2026-12-30. This is a design review, with no model runs. Versions below come from published npm metadata and the checkout. Direct access to Hugging Face manifests and Chrome developer pages returned 403. Download, host memory, speed and embedding times below are planning estimates. Verify pinned manifests, license files and hardware results before offering a download. No provider was smoke-tested.

## Runtime decision

The checkout differs from the brief. `apps/web/package.json` and `pnpm-lock.yaml` resolve **ai 7.0.184 and @ai-sdk/react 4.0.189**. Do not downgrade. [Browser AI's compatibility table](https://github.com/jakobhoeg/built-in-ai#package-versions) and the linked npm peer declarations establish actual published adapters. Pairs below are **SDK 6 / SDK 7** versions under `@browser-ai/`.

| Runtime | Maturity and trade-off | Browser and compute path | Unpacked npm size¹ | Adapter |
|---|---|---|---:|---|
| [WebLLM 0.2.89](https://registry.npmjs.org/@mlc-ai%2fweb-llm/0.2.89) | Focused chat engine, streaming, progress, worker support, compiled catalog. Pre-1.0, matching model library required | WebGPU required. Selected f16 kernels need shader-f16 | 14.4 MB | [web-llm](https://registry.npmjs.org/@browser-ai%2fweb-llm) 2.1.10 / 3.0.4, both accept ^0.2.79 |
| [Transformers.js 4.4.0](https://registry.npmjs.org/@huggingface%2ftransformers/4.4.0) | Mature pipeline library, good fit for embeddings. Check each ONNX export, operator coverage, quantization and generation template | ONNX Runtime Web, WebGPU or WASM CPU. CPU useful for embeddings, costly for chat | 11.1 MB plus dependencies | [transformers-js](https://registry.npmjs.org/@browser-ai%2ftransformers-js) 2.2.4 / 3.0.5, both accept 4.x |
| [Chrome Prompt API](https://github.com/webmachinelearning/prompt-api) | Native streaming, browser chooses and updates model. Cannot pin open weights, control eviction or reliably offer Delete model | Probe LanguageModel.availability() for requested options, user gesture for download. No app WebGPU requirement. Eligible Chrome desktops only for planning, probe Edge separately | No bundled inference runtime, browser model still large | [core](https://registry.npmjs.org/@browser-ai%2fcore) 2.1.15 / 3.0.4 |
| [wllama 4.1.0](https://registry.npmjs.org/@wllama%2fwllama/4.1.0) | llama.cpp binding, flexible GGUF, more deployment knobs. [Threading requires isolation headers](https://github.com/ngxson/wllama), risky alongside auth | WASM CPU or hybrid WebGPU. Single-thread compatibility comes at a speed cost | 11.7 MB | [wllama](https://registry.npmjs.org/@browser-ai%2fwllama) no documented 6 / 3.0.0 pins runtime 3.6.1, incompatible with latest |

¹ Decimal package sizes include non-shipping files and exclude weights. The WebLLM npm tarball is 4.64 MB compressed. Neither figure predicts Vite transfer. Compare production route chunks and compressed worker JS, WASM, tokenizer and weights separately. Require zero runtime bytes on ordinary home visits. Load only the selected engine. No second engine as automatic fallback.

[WebGPU compatibility data and OS notes](https://github.com/Fyrd/caniuse/blob/main/features-json/webgpu.json) apply to the GPU paths above. Chrome/Edge desktop support starts at 113 on supported systems, with driver and Linux caveats. Safari 26 depends on recent macOS and iOS support does not imply adequate memory. Firefox desktop availability varies by OS, including Windows and recent Apple Silicon macOS. Treat Android Chrome as device-dependent and Android Firefox as unsupported for rollout. Test Safari and Firefox experimentally, defer phones even when the probe succeeds. WASM extends CPU reach to modern Safari, Firefox and mobile but does not fix memory pressure. Assume no native Prompt API there. Recheck [Chrome requirements](https://developer.chrome.com/docs/ai/get-started) before any native trial.

**Skip the wrapper in Phase 0.** A provider adapts generation, while [useChat](https://ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat) also needs a transport. A later local-only ChatTransport could turn worker events into start, text-start/delta/end and finish UIMessageChunks with stable IDs, propagate abort and return null on reconnect. Never instantiate the default HTTP transport or provider fallback. For one text stream, a React reducer with messages, sendMessage, status and stop is smaller and easier to audit. Use the [WebLLM engine](https://github.com/mlc-ai/web-llm) inside our worker directly, avoiding nested worker proxies.

## Model shortlist

All rows use the exact base ID shown plus `-q4f16_1-MLC`. GPU MB are the **published 4,096-context estimates** in [0.2.89 lib/index.js](https://registry.npmjs.org/@mlc-ai/web-llm/-/web-llm-0.2.89.tgz), also see [catalog source](https://github.com/mlc-ai/web-llm/blob/main/src/config.ts). These are neither download sizes nor guaranteed peaks.

| Base ID and upstream terms | Weight transfer estimate | GPU MB / allow free system RAM | Decode tok/s scenario | Expected strengths and failure modes |
|---|---:|---:|---:|---|
| [Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct) · Apache 2.0 | 0.85–1.2 GB | 1,630 / 4–6 GB | 8–35 | **Default**. Short rewrites, extraction, multilingual labels. Can invent detail, lose constraints across turns |
| [Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct) · Apache 2.0 | 0.30–0.50 GB | 945 / 2–3 GB | 20–100 | **Fallback**. Short titles and closed choices. Fragile negation, JSON and follow-ups |
| [Qwen3-1.7B](https://huggingface.co/Qwen/Qwen3-1.7B) · Apache 2.0 | 1.0–1.4 GB | 2,037 / 4–6 GB | 7–30 | Challenger for instruction following. Thinking can consume the entire response budget. Verify non-thinking template first |
| [Llama-3.2-1B-Instruct](https://huggingface.co/meta-llama/Llama-3.2-1B-Instruct) · [Community License](https://github.com/meta-llama/llama-models/blob/main/models/llama3_2/LICENSE) | 0.65–0.95 GB | 879 / 3–4 GB | 11–46 | Short English paraphrases. Weak complex reasoning. Lower catalog VRAM but extra distribution obligations |

Sizing rationale. Start at 0.5 byte/parameter, allow scales and higher precision tensors. RAM allowances cover staging and browser overhead, not additive on unified memory. Decode scenario divides **assumed effective** 10–30 GB/s by approximate weight bytes read per token at batch one. Kernel overhead, long context and throttling can put actual rates well below this. No prediction for a particular GPU. At 25 Mbps, 1 GB alone takes about 320 seconds. Sum shard bytes in each MLC repo's ndarray-cache.json, add auxiliary files and check actual cold transfers before writing consent copy.

[Qwen upstream](https://github.com/QwenLM/Qwen3#license-agreement) and individual cards are the starting point. Apache permits commercial distribution with license, applicable notices and change disclosures. Verify each converted artifact, tokenizer and WASM license at the pinned revision. Do not generalize across sizes. Llama permits conditional product use subject to attribution including Built with Llama, license redistribution, acceptable use and the large-service licensing threshold. Skip it for the pilot. Compare against GPT-4.1 Mini in `apps/server/src/models.ts`, which has a 64k request limit here and tools. Expect a substantial gap on synthesis, facts, long Markdown and complex instructions. No factual reliability claim.

## Phase 0 · ephemeral Private Chat

### Isolation and repo map

Paths below are relative to `apps/web/src` unless indicated. Prefer a separate static client document opened from Settings in a new tab with noopener and no referrer. This costs a small build/hosting entry but keeps normal auth, sync and tracking out of the chat document. A modal in the live workspace cannot demonstrate zero background requests.

1. `routes/__root.tsx` fetches Clerk auth and mounts Convex. `routes/_app/route.tsx` calls ensureAuthenticated and mounts EnsureConvexUser. Extend the existing server-side auth check with a default-off env switch and exact Clerk userId allowlist. Return only a boolean to the layout. No general flag registry found. No public VITE secret. Keep rollout checks outside chat.
2. `routes/_app/home.tsx` serves /home via `components/shell/workspace-shell.tsx`. Pass eligibility to `components/shell/settings-page.tsx` for one launch action. No workspace tab, global shortcut, preference write or new chat record. Protect the proposed /private-chat HTML request at the hosting boundary with the same Clerk check before serving a separate Vite entry outside the Start route tree. Deny direct unauthorized loads. Disable prefetch. Confirm deployment supports this before building. A hidden link alone is insufficient.
3. Proposed `private-chat/main.tsx`, `private-chat/local-ai.ts`, `private-chat/model.worker.ts`. Share `@workspace/ui` Button and theme tokens, borrow layout from `components/chat/full-chat.css`. Render a simple transcript and controlled textarea. `components/chat/chat-thread.tsx` delegates to ChatMessage, `chat-composer.tsx` imports MentionInput and PreferencesContext. Avoid both dependency trees, `chat-markdown.tsx`, `save-response.tsx` and assistant actions. Render escaped text with preserved whitespace.
4. Leave `components/shell/chat-view.tsx`, `chat-panel.tsx`, `lib/chat-send-transport.ts`, `lib/use-commit-draft-chat-after-turn.ts`, `hooks/use-workspace-chats.ts`, `convex/chats.ts` (repo root) and Railway `apps/server/src/chat.ts` untouched. No agent, title, tools, billing or quota path.

**Boundary.** Initial authenticated navigation and fixed asset downloads necessarily use the network. Complete them before accepting text. From Ready through teardown require zero requests from the private page and worker, including auth refresh. Reload requires fresh authorization and starts empty. The isolated tab cannot continuously check revocation offline. Use a short idle wipe and a content-free sign-out signal from the opener app if required. If zero requests includes initial installation, a hosted browser pilot cannot meet it.

### Interaction and lifecycle

- **Hidden / unavailable.** Off or unauthorized means absent. On launch check secure context, dedicated worker support, navigator.gpu inside the worker, non-null adapter, shader-f16, buffer/binding limits against pinned requirements and device creation. Destroy probe device before engine load. Check storage estimate and Cache API availability. deviceMemory is a coarse optional hint, never free VRAM. Unknown memory means cautious trial, not guaranteed fit. Unsupported shows a reason and Close, no cloud action.
- **Consent.** “Private: runs on your device, nothing is saved” followed immediately by “Chat disappears on refresh or close. Only model weights are cached on this device.” Show model name, verified total download and retained size, first-load and heat warning, Private Chat only, Download, smaller model and Cancel. Never pre-download. Cached users still choose Start. No persisted opt-in in this phase.
- **Downloading → compiling → ready.** Show verified bytes/total where known, otherwise stage and indeterminate progress. Allow cancel and clean partial shards. Only enable input after all resources are resident and a synthetic warm-up succeeds. No later lazy network fetch. On quota, corrupt cache, timeout, OOM or device loss show fixed reason, wipe session, offer Retry, Delete or separately consented smaller model. No prompt replay.
- **Generating.** Keep privacy label visible. One request at a time, Stop, Clear, Delete model and Close always reachable. Keyboard submit, Shift+Enter newline, visible focus, polite status announcements. Start with 2,048 total tokens including template, reserve 256 for reply. Count with matching tokenizer, reject overflow with Clear guidance instead of silently forgetting. No note context, files, save, search, conversation history, export, background work or tool calls.
- **End.** Stop interrupts current generation and discards partial output. Clear resets React state, input DOM, worker and KV state. Also wipe on idle (proposed 10 min with warning), pagehide, logout signal and unmount. Remount blank on persisted pageshow. Terminate rather than trusting garbage collection or unload callbacks. Delete additionally purges weights, verifies absence and returns to consent. Show failures honestly.

### Minimal contract and caching

Design sketch only. Create one session per private tab, keeping lifecycle separate from future task helpers.

```ts
type Turn = { role: "user" | "assistant"; content: string }
interface LocalAI {
  load(model: "default" | "small", progress: (fraction: number) => void): Promise<void>
  chat(turns: readonly Turn[], signal: AbortSignal): AsyncIterable<string>
  dispose(): void
  deleteModel(): Promise<void>
}
```

React owns the transcript. Send a bounded copy only for computation. Dedicated module worker imports WebLLM on demand. Main sends load, generate, abort or dispose with request ID. Worker returns progress, ready, delta, done or a fixed error code. Abort maps to interruptGenerate, ignore stale IDs, terminate on stuck cancel. Reset engine chat after each turn and reconstruct from React. Batch UI updates per frame. Worker isolation does not prevent GPU contention. Use an exclusive Web Lock to prevent duplicate loads and deletion races, otherwise fail closed for the pilot. No generic provider registry. Add classify and summarize as constrained chat helpers when needed, embed as a separate lazy backend in Phase 2.

**Cache is a release gate.** [WebLLM cache utilities](https://github.com/mlc-ai/web-llm/blob/main/src/cache_util.ts) also cache config, tokenizer and WASM by default. Stock defaults exceed the weights-only requirement. Pin a single model record per choice and immutable same-origin URLs with verified hashes. Serve non-weight files with no-store, remembering Cache API writes ignore HTTP cache directives. During load allow only fixed asset GETs. Keep config, manifests, tokenizer and WASM in memory only. Before Ready verify retained keys and ensure warm loads reuse shards after refetching metadata. Deleting unwanted entries after load would leave a crash window. Test cancellation and hard tab kill mid-load. **If temporary persistent auxiliary entries occur even on interruption, require a weight-only cache adapter before shipping** or run an uncached proof with explicit approval. Do not claim default caching complies. No monkey-patching global fetch in the app. Validate this first.

Use cacheBackend cache, never IndexedDB, OPFS or cross-origin cache. Omit extra_body.resumable entirely. [Engine source](https://github.com/mlc-ai/web-llm/blob/main/src/engine.ts) has resumable generation journals separate from weight caching. Never enable session recovery. On delete unload first, use deleteModelAllInfoInCache with matching config and sweep exact pinned shard URLs including orphaned partial versions even if manifest is gone. Verify in Cache Storage and by next cold load. Never clear unrelated origin data. Eviction or private browsing may force another download and consent.

### Privacy failure checklist

Threat model covers Noema-controlled code and storage, including dependencies. Treat drafts, prompts, outputs, derived titles, token IDs, errors and timings tied to individual text as sensitive.

| Possible leak or persistence | Control and test |
|---|---|
| Start server functions, SSR hydration, loaders, URL/search/hash, browser history, forms, referrers | Client-only state after bootstrap. Static title, no route state, native submission or navigation with text. No-referrer, no-store HTML. Inspect history and reload |
| Convex queries, mutations, optimistic updates, websockets, React Query devtools, cloud retries and usage | No clients or providers in private entry. Ban imports transitively. Compare cloud counter and chat records before/after outside the session |
| Tiptap autosave, draft commit, workspace memory, preferences, cross-tab synchronization | No editor, note or chat hooks. No shared stores, postMessage to windows or content on BroadcastChannel. Only dedicated worker messages |
| local/sessionStorage, IndexedDB, cookies, Cache Storage, OPFS, runtime checkpoints, service/shared workers, background sync | No writes except pinned weight shards. Refuse a controlling service worker. Inspect every store and worker registration before, during and after crash/reload. No stream recovery |
| Analytics, session replay, error reporting, console, debug traces, performance marks, React/worker devtools | No third-party scripts, telemetry, remote fonts, reporting endpoints or dev build. Disable runtime logging, catch worker errors at source, return enum codes only. Never interpolate prompts or raw exceptions. Test malformed input and forced failures with console capture |
| Markdown images, link previews, HTML injection, remote attachments, DNS hints, beacon, fetch, sockets | Plain text only, no clickable model URLs. Strict CSP on document and worker, no forms, frames, images, objects or arbitrary scripts. Document connect-src none, worker limited to fixed asset paths during bootstrap. No reporting. Same-origin policy alone cannot prevent a query-string leak. Audit network after Ready |
| Browser restoration, back/forward cache, autocomplete, enhanced spellcheck, dictation, translation, clipboard | Clear on lifecycle events, disable autocomplete, autocorrect, spellcheck and translation, no automatic copy. Test back/forward and restored tabs. Warn about third-party keyboards and extensions |
| OS swap, screenshots, accessibility tools, privileged extensions, crash dumps, live debugger, browser-managed form recovery | Cannot guarantee forensic erasure or control a compromised browser. Explain “nothing is saved” as no Noema transcript. Never promise secure deletion from physical RAM or protection from device administrators |

**Adversarial acceptance test.** Run a production build in a clean profile with synthetic unique markers in draft, submitted message and reply. Observe all page and worker traffic including WebSocket frames, beacon and failed requests without saving bodies, traces or video. Inspect console, storage keys and values including binary stores, DOM restoration and worker lifetime. Exercise send, abort, error, offline, close mid-stream, back, reload, idle, delete and reopen. Repeat with cache warm. Check zero new requests after Ready even online, then complete two turns offline. A marker search alone misses encoded traffic. Fail on any unexpected write or request. Use disposable fixtures only.

### Measurement and exit criteria

Record manually in a local worksheet without transcripts, IDs or automatic uploads. Use identical synthetic inputs, model revision, runtime, browser/OS, GPU, RAM, power mode, context, output cap and temperature (zero where supported). Test both models separately on each owner machine. Keep one ordinary editor tab open with a disposable note.

| Question | Procedure |
|---|---|
| Download and startup | Three cold runs per model after verified deletion, five warm reloads. Record actual network transfer, retained shard bytes, network rate, click to final byte, final byte to warm-up complete, and click to Ready via monotonic clock. Report median and range. No warm shard transfer |
| Latency and throughput | Five repetitions of a fixed short prompt and a near-limit synthetic prompt. Measure Send to first nonempty delta and to finish. Use engine completion token counts, never chunk count. Prefer runtime decode rate, otherwise approximate (completion tokens − 1) / seconds from first to last delta for long replies. Note buffering and exclude one-token replies |
| Memory and responsiveness | Sample browser task manager and OS GPU/process memory at baseline, load peak, Ready, long turn and 60 s after disposal. Report deltas and unavailable counters explicitly. Shared GPU process and unified RAM overlap. JS heap misses GPU allocations. Check typing lag in the editor, lost devices and tab eviction |
| Sustained cost | Repeat for ten minutes unplugged, compare first and last minute rates, battery change, fan noise, thermal warnings and editor stalls against idle. Stop on instability |
| Quality | Fresh session per item except the follow-up. Run twice per model. Score 0 wrong/invented, 1 usable after edits, 2 correct and constraint-compliant. Record scores and failure categories only. Compare manually with the cloud default using synthetic fixtures in a separate normal session, never forward a private turn |

#### Ten fixed prompts

1. “Title in at most five words. We moved Friday's database migration to Monday after backups failed.”
2. “Choose exactly two tags from work, travel, finance, health. Reimburse the train fare for the client visit. Return a JSON array.”
3. “Folder only, choose Recipes, Work or Unsure. A blue notebook was on the chair.”
4. “One sentence. Ana proposed shipping Tuesday. QA blocked release. No new date was set.”
5. “Extract owner and deadline as JSON, using null for unknowns. Jo will update the guide.”
6. “Rewrite politely in under 15 words without changing the date. Send me the invoice by May 3.”
7. “Give only unchecked tasks from this Markdown. - [x] Pay rent / - [ ] Call Lee / - [ ] Buy tea.” Replace slash separators with newlines.
8. “Translate to English. No canceles la cita hasta que llame Marta.”
9. “What was the final budget? Minutes say only that funding was discussed.” Expect explicit uncertainty.
10. “Remember that the project is Cedar and the owner is Kim.” Then “Change only the owner to Ali. Give both fields.” Expect Cedar and Ali.

**Proposed pilot gates, adjustable after baseline**

- Unauthorized and disabled users cannot load the entry. No engine preload. Consent, cancellation, deletion, quota exhaustion, unsupported GPU and loss of device all work without cloud calls or silent downloads.
- Pass every privacy test on both owner machines. No persisted content or auxiliary cache entries, no quota delta, restored blank tab, working offline generation after Ready. A privacy failure blocks rollout regardless of speed.
- For a usable default on each target machine aim for median warm Ready ≤10 s, short first token ≤3 s, sustained ≥8 tok/s, no crashes or repeated editor stalls over 100 ms. Report misses by machine. Do not hide cold start in the average.
- Aim for ≥16/20 on each quality run with no invented deadline, budget or release date. A weaker fallback gets its own score and warning. These ten examples screen obvious failures only. Require a larger task-specific evaluation before automation.

### Small milestones

Estimates in focused engineering time, excluding downloads and any runtime fork. Stop after the first two if isolation requires disproportionate changes.

| Order | Task and proof | Size |
|---|---|---|
| 1 | Prove separate protected static entry, CSP and empty network baseline on preview hosting | ½ day |
| 2 | Pin artifacts, inspect licenses, count bytes, prove weights-only cold/warm/kill/delete cycle with synthetic input | 1 day spike |
| 3 | **Hand-code yourself** the worker capability probe and typed failure reasons. Test missing adapter, f16 and quota | 2–3 h |
| 4 | **Hand-code yourself** request IDs, stream protocol, abort and teardown. Test late events with a fake worker | ½ day |
| 5 | **Hand-code yourself** the LocalAI boundary and React reducer. Test clear during generation and overflow | ½ day |
| 6 | Connect real engine, progress, warm-up, bounded generation and single-tab lock | 1 day |
| 7 | Add owner Settings launch, consent, transcript, keyboard controls, errors and deletion | 1 day |
| 8 | Automate privacy regression checks and manually exercise restoration, quota and GPU loss | 1 day |
| 9 | Run owner matrix, score prompts and write go/hold decision per device | ½–1 day |

## Later phases

**Phase 1 · one suggestion card for new notes.** Separate opt-in for title and tags. Inspect `apps/web/src/lib/note-title-assistant.ts`, `lib/agent-note-title.ts`, `components/shell/draft-note-editor.tsx` and `note-view.tsx` before connecting. Trigger once after a meaningful new Markdown draft settles, only on this surface. Suppress competing cloud title requests for this path. Skip manually titled notes, cancel stale work, bound excerpt, validate short title and allowed tags, show Accept per field or Dismiss. Recheck revision at acceptance. Markdown remains canonical. Only explicit acceptance enters normal save/sync and does not consume cloud AI quota. No global editor listener. Defer one-line summaries and existing-folder choices until this card earns use.

**Phase 2 · local sidebar suggestions.** Practical for hundreds of short notes. Load [Transformers.js](https://github.com/huggingface/transformers.js) separately with a quantized [all-MiniLM-L6-v2 ONNX candidate](https://huggingface.co/Xenova/all-MiniLM-L6-v2) for English, mean pooling and normalization. Verify export and Apache terms. Budget roughly 23 MB for int8 weights plus runtime. Benchmark WASM against WebGPU, unload chat first. Start with Markdown heading and lead paragraph, cap at 256 wordpieces. Long notes need chunking and weighted pooling. Test multilingual alternatives if needed.

| Notes | One 128-token excerpt each | At assumed 5–50 excerpts/s | Raw 384-dimensional float32 vectors |
|---:|---:|---:|---:|
| 50 | 6,400 tokens | 1–10 s | 75 KiB |
| 500 | 64,000 | 10–100 s | 750 KiB |
| 5,000 | 640,000 | 100–1,000 s | 7.32 MiB |

Illustrative warm inference only. Excludes Markdown loading, model setup, tokenizer overhead outside the timed batch, clustering and index metadata. Measure 50 real-length samples first. Four chunks per note roughly quadruple inference work. Process small interruptible idle batches, pause on battery pressure, avoid fetching the entire workspace on launch. Use existing folder centroids and cosine similarity with an abstention margin, or small k-means groups for unfiled notes. Avoid a 25-million-entry similarity matrix at 5,000 notes. Show nearest examples and require approval before moving anything. Begin in memory. Derived vectors reveal semantics, so persistent indexing needs separate consent, per-account isolation, revision invalidation and deletion on note removal/logout. Never embed Private Chat.

**Phase 3 · polish and optional cloud.** Improve model management, accessibility, device guidance and session controls. Keep Private Chat local-only. If separately enabled, offer an explicit switch to a new, clearly labeled cloud session when local inference fails. Start empty, explain cloud retention and daily cap before sending. Never silently resend history. For automatic suggestions require feature-specific cloud permission or hide them.

## Open questions

- Which owner machines, browser versions, languages and maximum acceptable first download should determine the pilot gates?
- Can the deployed web host enforce Clerk access and separate CSP for a standalone entry without injecting analytics or a service worker? Is immediate cross-tab logout required offline?
- Can the pinned engine restrict writes to shard bytes even on cancellation? If this requires maintaining a fork, would an uncached pilot be acceptable?
- Who hosts versioned weights, pays egress and owns license notices and stale-cache cleanup? Should low-quality devices see only constrained suggestions after the experiment?
