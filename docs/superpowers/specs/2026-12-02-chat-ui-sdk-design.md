# Chat UI SDK — design

Date: 2026-12-02  
Status: draft (awaiting user review)  
Branch context: `feat/chat-refine` already adopted the shadcn primitives for the thread chrome; this spec is the remaining mapping.

## Goal

Finish moving Ask Noema from a custom `UIMessage` renderer onto **shadcn/ui AI Elements** — the UI SDK that sits on Vercel AI SDK `UIMessage` parts. Keep Convex persistence and the Hono run as they are. Treat chat as a typed, interactive protocol, not a markdown dump with JSON tool traces.

This is a product-and-architecture spec. It does not schedule a single implementation PR for every pattern below.

## What “UI SDK” means here

Locked interpretation: **shadcn/ui AI Elements** (patterns composed from `@workspace/ui` + `@shadcn/react`), driven by AI SDK 6 `UIMessage` parts.

Not these, for this pass:

| Candidate | Why not the chat surface |
| --- | --- |
| Vercel `elements.ai-sdk.dev` | Deprecated end of November 2026; shadcn is the replacement, and this repo already copied the replacement primitives |
| `assistant-ui` | A second chat framework on top of `useChat`; fights Noema chrome and the existing shadcn thread |
| Tiptap UI / Tiptap AI Toolkit | Right for **in-note** edit review later; wrong as the chat thread. Paid Pro toolkit also fights the hand-code + budget rules |
| Clerk UI | Auth theming only |

AI Elements are copy-in patterns, not an npm chat widget. The code stays in this repo. The value is the **shared shape**: every agent step is a `Trace` line; every turn is a `Message`; write actions pause as `Confirmation`; sources are `source-url` parts.

## Current state

`feat/chat-refine` already has the chrome:

| Layer | What exists |
| --- | --- |
| Run | Hono `streamText` → `toUIMessageStream` / `createUIMessageStreamResponse`; Convex rows are `UIMessage`-shaped |
| Client | `@ai-sdk/react` `useChat` + `DefaultChatTransport` in both `ChatView` and `LiveChatPanel` |
| Thread | `MessageScroller` (`@shadcn/react/message-scroller`), `Message`, `Bubble`, `MessageFooter` |
| Composer | Input Group + Attachment + model menu — the Prompt Input pattern, with Noema compact/expand behavior |
| Parts | Custom `message-parts.tsx`: fence-split text, JSON `<pre>` for tools, Trace-wrapped reasoning/sources |

Gaps that keep it from being a UI SDK:

- Assistant text is `whitespace-pre-wrap` plus a regex fence splitter. No streaming markdown, lists, links, or inline code.
- Installed `CodeBlock` is only used when a fence matches; the rest of the reply is plain text.
- Tool parts are grouped into a generic “Used …” Trace and dump `input`/`output` as JSON. `read_note` is not a note card.
- `approval-requested` is mapped to a Trace `pending` status, not a Confirmation Item with Approve / Deny.
- `source-*` parts are skipped in the main pass and reattached as a URL list. Titles and inline citations are unused.
- `ChatView` and `LiveChatPanel` duplicate `useChat` wiring.
- Message actions are copy + stop. Product already asked for edit, regenerate, and “Save to note.”
- Tools are untyped on the client (`UIMessage` with default generics), so part rendering cannot exhaustively switch on `tool-read_note`.

## Why this is better for the AI

The model already speaks in parts. The UI SDK is the other half of that language. Without it, the agent can only talk in text; with it, the agent can **do things the user can answer**.

1. **Typed tool parts are widgets, not logs.** `tool-read_note` / `tool-update_note` / `tool-web_search` become distinct React branches (`tool-${name}`). The model’s structured output is the component’s props. That is the Phil Pitus generative-UI path named in the product brief.
2. **Approval is a protocol, not a prompt.** AI SDK `needsApproval` + `addToolApprovalResponse` + `lastAssistantMessageIsCompleteWithApprovalResponses` pauses the run until the person clicks. This is how chat-originated `update_note` obeys “propose freely, commit only on accept” without a second ad-hoc review widget inside the bubble.
3. **Data parts let the agent emit UI that is not a tool.** `data-task`, `data-proposal`, `data-citation` stream as first-class parts with stable ids (the SDK replaces a data part with the same id). A plan, a ghost-block preview, or a “Used 3 notes” chip does not have to be smuggled through markdown.
4. **Sources are model output.** `sendSources: true` (or explicit `source-url` writes) survive persistence because `parts` is already opaque JSON. The UI SDK just renders them. Today those parts are dropped from the visible thread except as a trailing URL list.
5. **The agent can ask, not only answer.** Questionnaire / choice parts turn ambiguous asks into clicks that become the next user message. That is cheaper and more reliable than hoping the person types “option 2.”
6. **Client tools close the note loop.** A tool with no server `execute` runs in the browser (`onToolCall`). That is the slot for “open this note,” “scroll to this heading,” or later Tiptap `executeTool` — the model names the action, the editor performs it, the result goes back into the same turn.

The AI does not get smarter because the buttons are prettier. It gets a **return channel** (approve, pick, open, save) that is as structured as the tool call it made.

## Why this is better for the person

1. **Readable streaming.** Streamdown (the AI Elements markdown path) renders tokens as they arrive: headings, lists, links, tables, code routed to `CodeBlock`. The current fence splitter only helps once a closing ` ``` ` exists, so mid-stream code and lists look like garbage.
2. **Activity that collapses.** Tool / Task / Reasoning open while running and close when done, unless the person opened them. JSON dumps stay hidden behind a one-line “Read the note.”
3. **Trust for writes.** Approve / Deny on `update_note` and similar write tools matches the sovereignty rule. Deny streams `output-denied`; the model continues without having edited anything.
4. **Citations you can check.** Inline citation chips in the sentence, plus a “Used N sources” Trace. Note citations can deep-link into the editor instead of a URL.
5. **Actions on the turn.** Copy, stop, retry (`regenerate({ messageId })`), edit the last user bubble back into the field, Save to note. `MessageFooter` is already the slot.
6. **One thread language in rail and full chat.** Same parts renderer, same scroller, same composer contract. Only density (`surface="rail"`) changes.
7. **Less custom surface area.** New tools inherit Tool + Confirmation + typed output widgets instead of another branch in a 550-line parts file.

## Approaches

### A — Finish shadcn AI Elements on the existing run (recommended)

Keep Hono + Convex + `useChat`. Replace the custom parts renderer with explicit AI Elements patterns. Add `Item` + `HoverCard` (and Streamdown) as needed. Type `NoemaUIMessage` from the server tool set.

**For:** Matches the locked stack and the work already on `feat/chat-refine`. Copy-in code we own. Directly enables HITL, citations, and generative widgets. Lowest risk to persistence.

**Against:** We still write the mapping. We do not get a drop-in chatbot template (TanStack Start ≠ the Next.js template).

### B — Adopt `assistant-ui` (or similar) as the chat runtime

Replace thread, composer, and part rendering with an external chat SDK that already speaks AI SDK.

**For:** Faster “complete chatbot” if we accepted its chrome.

**Against:** Third runtime next to shadcn + TanStack Start. Restyling to Noema’s floating rail, compact composer, and violet-only-for-AI rule is a project of its own. Does not help in-note review.

### C — Make Tiptap the chat surface

Render each message as a Tiptap document; give the model Tiptap AI Toolkit tools (`tiptapRead` / `tiptapEdit`).

**For:** Document-aware edits; closest to the killer in-note feature.

**Against:** Chat is not a document. Toolkit is Pro (budget + “hand-code the flagship widget”). Markdown is the note source of truth; putting chat bodies in ProseMirror fights that. Wrong layer for web search, memory, and project tools.

**Recommendation:** **A** for chat. Keep Tiptap on the note. When chat proposes a body edit, the Confirmation (or a `data-proposal` card) is the chat-side affordance; the ghost block in the note is the commit surface — one review system, two views, as already locked in the proposal/review spec.

## Design

### Architecture

```
UIMessage parts (AI SDK)
        │
        ▼
 Noema part mapper  ── typed switch on part.type
        │
        ├─ text            → Streamdown + CodeBlock
        ├─ reasoning       → Reasoning (Trace)
        ├─ tool-*          → Tool (Trace) or Confirmation (Item) if approval-requested
        ├─ tool-read_note  → note card (generative widget) once output-available
        ├─ source-url      → Sources + optional Inline Citation
        ├─ file            → Attachment
        ├─ data-task       → Task (later)
        └─ data-proposal   → proposal card → ghost blocks on the note (later)
        │
        ▼
 Message / MessageScroller / Prompt Input   (@workspace/ui)
```

Hono still owns the run. The mapper lives in `apps/web/src/components/chat/`. Shared primitives stay in `packages/ui`. Do not introduce a `components/ai-elements` tree; compose from `@workspace/ui` the way Chat / Message / Prompt Input already do.

### Typed message

Define one message type from the server tool set and use it on both sides:

```ts
type NoemaUIMessage = UIMessage<NoemaMeta, NoemaDataParts, InferUITools<typeof tools>>
```

- `NoemaMeta`: optional `modelId`, reasoning duration, cost — only what we persist today plus what a footer needs.
- `NoemaDataParts`: start empty; add `task` / `proposal` when those features ship.
- Client `useChat<NoemaUIMessage>()` and the parts mapper share this type so `part.type === "tool-read_note"` is exhaustive.

Opaque Convex `parts` JSON stays. Types are a compiler contract, not a schema migration.

### Part → pattern map (this pass vs later)

| UIMessage part | AI Elements pattern | This pass | Later |
| --- | --- | --- | --- |
| `text` | Streamdown + Code Block | Yes | — |
| `file` | Attachment | Already | Image preview |
| `reasoning` | Reasoning (Trace, open while streaming) | Yes | Duration metadata |
| `tool-*` (generic) | Tool (Trace) | Yes | — |
| `tool-read_note` output | Note card widget | Yes (first generative widget) | Open-in-editor action |
| `tool-*` `approval-requested` | Confirmation (Item) | Yes for any write tool we add | `update_note` |
| `source-url` / `source-document` | Sources | Yes | Inline Citation in Streamdown |
| `step-*` | Hidden | Already | — |
| `data-task` | Task | No | Multi-step workspace jobs |
| `data-proposal` | Custom card → ghost blocks | No | Killer in-note review |
| Questionnaire | Choice chips | No | Ambiguous command-bar routing |

### Confirmation and sovereignty

When a tool mutates workspace truth (`update_note`, later `forgetMemory`, `create_project_from_chat`):

1. Server tool sets `needsApproval: true` (or equivalent AI SDK 6 approval config).
2. Part arrives as `approval-requested`.
3. UI renders Confirmation **outside** Trace (AI Elements rule: a pending approval is a prompt, not activity).
4. `addToolApprovalResponse({ id, approved })`.
5. `useChat({ sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses })`.
6. Approve → tool executes on Hono → output widget. Deny → `output-denied` → model continues.

Read tools (`read_note`, `search_workspace`, `web_search`) do not ask. This is the chat-side half of “commit only on accept.” The note-side half remains ghost blocks; chat Confirmation must not silently apply body text.

### Composer and actions

Keep the current compact/expand Prompt Input. Do not replace it with the stock always-expanded demo. Add:

- Stop on the composer while `status === "streaming"` (in addition to the message footer).
- Retry via `regenerate` on assistant `MessageFooter`.
- Edit last user message: put text back in the field (AI Elements Message “Edit”).
- Save to note: out of this pass’s renderer work; the footer slot is reserved.

### Shared hook

Extract the duplicated `useChat` + hydrate + model persist + draft commit from `ChatView` and `LiveChatPanel` into one hook (for example `useNoemaChat`). Surfaces stay presentational.

### Tiptap (non-goal for the thread, reserved for notes)

Do not render chat messages as Tiptap documents. Do not install `@tiptap-pro/client-ai-toolkit` for this spec.

When in-note review ships, chat may call a **client** tool that applies a proposal to the focused editor. That is Approach A’s client-tool slot, not Approach C. Markdown remains the note source of truth; ghost blocks are review UI on top of it.

## Out of scope

- Changing Convex message schema or Hono persistence timing
- Model catalog UX beyond the existing picker
- Web search / memory / Composio tools themselves (only how their parts render once they exist)
- Command bar unification
- Cost meter, checkpoints, queue, subagents, terminal, file tree
- Replacing `@ai-sdk/react`

## Implementation slices (when approved)

1. **Mapper + Streamdown + CodeBlock** — readable assistant text; keep current tool Trace.
2. **`NoemaUIMessage` + Tool/Reasoning/Sources patterns** — drop JSON `<pre>` as the default; typed `read_note` card.
3. **`useNoemaChat`** — one hook, both surfaces; enable `regenerate` / edit.
4. **Confirmation** — add `Item`; wire approval on the first write tool (likely `update_note` when that tool exists).
5. **Inline citations + Save to note** — after sources look right.

Each slice should be independently shippable on the rail and full thread.

## Open questions

1. Streamdown vs a smaller markdown renderer: prefer Streamdown because AI Elements Message documents it; switch only if the TanStack Start bundle cost is unacceptable.
2. Whether `read_note` output is a compact card in the rail (title + snippet + “Open”) or the same card as full chat.
3. Exact approval copy for `update_note` vs jumping straight to in-note ghost blocks with no chat Confirmation. Recommendation: Confirmation in chat **and** ghost blocks on the note for body edits; Confirmation-only for non-body writes (properties, memory).
