# Chat + UI SDK — design

Date: 2026-12-02  
Status: draft (awaiting user review)  
Source: [ui-sdk.dev](https://ui-sdk.dev) (Vercel Labs, beta)

Correction: an earlier draft of this file treated “UI SDK” as shadcn AI Elements. That was the wrong product. This spec is about **@ui-sdk/core / @ui-sdk/react**: reusable **behaviors** that agents compose into components, and a **bridge** (`snapshot` / `act` / `query`) so an agent can operate those components without screenshots.

## Goal

Move Ask Noema onto UI SDK in two ways that compound:

1. **The person** gets a Token Input as the one Ask bar (text + `@` notes + `/` commands + files + model), with keyboard-first behavior instead of a plain textarea.
2. **The assistant** gets client tools that read and drive the same controls the person uses — fill note properties, press Accept on a proposal, set composer tokens — through the UI SDK agent bridge, while the model still runs on Hono.

Keep Convex persistence, Hono `streamText`, and the existing shadcn thread chrome (Message, Bubble, Trace, MessageScroller). UI SDK is the layer for **operable controls**, not a replacement for how assistant markdown renders.

This is a product-and-architecture spec. It does not schedule a rewrite of the app shell.

## What UI SDK is

From [ui-sdk.dev](https://ui-sdk.dev): a library of behaviors (popup, selection, typeahead, roving focus, reorder, resize, viewport, virtualizer, …) written once in `@ui-sdk/core` and rendered in React (and other frameworks). Agents are taught to **build** new primitives from those behaviors, and to **use** what they build.

Three pieces matter for Noema:

| Piece | Role |
| --- | --- |
| Behaviors + `definePrimitive` | Keyboard, focus, ARIA, drag — the hard part of a control, owned by the SDK |
| Shipped components | Token Input, Command, Combobox, Field, Button, Resizable, Scroll Area, Trigger Menu, … |
| Agent bridge | `createAgent()` → `snapshot()`, `act({ steps })`, `query()`. Optional WebMCP for a browser-built-in agent |

The homepage claim that matters here: agents **read the page and work the controls directly, without screenshots** — faster and cheaper than vision-based computer use.

The snapshot **only includes UI SDK components**. A plain `<button>` or shadcn Input is invisible to the agent. Anything the assistant should operate has to be a UI SDK primitive (shipped or `definePrimitive`).

UI SDK is in **beta**. APIs can change. Adopt it behind a small surface, not as a wholesale replacement for `@workspace/ui`.

## Why this is better for the AI

Today the assistant **talks about** the workspace. `read_note` returns markdown; the person still clicks. That is a description of the UI, not a hold on it.

With the bridge, the assistant **uses** the workspace the same way the person does.

1. **Client tools, server model.** Official pattern: declare `agentTools` (`snapshot`, `act`, `query`) on Hono **without** `execute`. The UI message stream delivers the calls to the browser; `useChat({ onToolCall })` runs `agent.act` / `snapshot` / `query` and `addToolOutput`. Fits the locked rule: models stay on the agent server; the page owns DOM.
2. **Structured page, not pixels.** `snapshot()` returns `{ ref, component, label, value, actions }`. `act` is `{ ref: "Note type", action: "setValue", args: ["decision"] }`. No screenshot, no coordinate click, no “click the third gray chip.” Cheaper tokens, fewer mistakes, works with the screen reader name we already owe people.
3. **The same sovereignty rule, as a protocol.** `data-agent-confirm="Accept this proposed type"` pauses until the person agrees (`allow` on `createAgent`). Write tools do not silently commit. `details.source === "agent"` on change callbacks lets the app cancel an illegal value. This is “propose freely, commit only on accept,” implemented as UI permissions instead of a second review system that only exists in chat text.
4. **`stageChanges` is the proposal preview.** Experimental history helpers apply suggested values on the real controls and `revert()` if the person says no. That is provisional properties and light structure **on the note**, not a markdown suggestion in the bubble.
5. **`undoSource("agent")`.** One action undoes the agent’s field changes and keeps the person’s later edits. Matches “dismiss / undo a proposal pass.”
6. **Chat widgets the agent can drive.** A Confirmation, a context chip, a “Save to note” control only join the bridge if they are UI SDK primitives. Then a later turn can `press` Accept without inventing a tool per widget.
7. **Not WebMCP for v1.** `registerTools` would let ChatGPT’s in-browser agent drive Noema. Trust, privacy, and “one AI input” all argue against exposing the workspace to a third-party browser agent in v1. Keep the bridge for **our** Hono assistant only.

What the model still cannot drive: Tiptap note body. The editor is not a UI SDK primitive. Body edits stay on the existing path (chat tool → ghost blocks). Do not install Tiptap Pro AI Toolkit for this spec.

## Why this is better for the person

1. **One Ask bar, actually one.** Product rule: there is only ever one AI input. UI SDK **Token Input** is that field: mixed text + tokens (files, `@` notes, `#` tags, model), with **Trigger Menu** on `@` / `/`. Tokens move, delete, and copy as one piece. The current composer is a textarea plus a hidden file input; mentions and commands are not first-class.
2. **Keyboard-first, for real.** Behaviors own arrow keys, typeahead, one Tab stop, focus recovery. That is the Tolaria feel the brief named, without hand-rolling listbox/combobox ARIA in every widget.
3. **The assistant leaves fingerprints you can reverse.** Agent-sourced changes are visible (`details.source`), confirmable, and undoable. The person is not watching a black-box `update_note` mutation.
4. **Same control, two operators.** A note-type Select the person uses is the Select the assistant `setValue`s. No parallel “AI form” and “human form.”
5. **Composer density can stay Noema.** Token Input is unstyled parts. Keep the compact/expand rail chrome, Attachment-like token chips, and violet-only-for-AI. Do not ship the stock marketing Token Input look.
6. **Later, not this pass:** Command (palette), Resizable (pane stacks), Scroll Area follow-to-end (thread), Waterfall (tool traces). Those are good fits; they are not required to prove the bridge.

## Current stack vs UI SDK

| Layer | Today | After this spec |
| --- | --- | --- |
| Transcript | shadcn Message / Bubble / Trace / MessageScroller | Unchanged |
| Composer | Input Group + textarea + file input | Token Input + Trigger Menu, still in the rail/full layouts |
| Note properties | shadcn Field / Input | UI SDK Field + Select/Combobox so they appear in `snapshot` |
| Proposal Accept | Not shipped | UI SDK Button with `data-agent-confirm` |
| Agent tools | `read_note` on Hono | `read_note` **plus** client `snapshot` / `act` / `query` |
| Note body | Tiptap Markdown | Unchanged; ghost blocks still the body-commit path |
| App shell | shadcn Sidebar in floating cards | Unchanged (hand-coded shell stays) |

Two UI kits coexist on purpose. shadcn remains chrome and transcript. UI SDK is added for controls the assistant must see.

## Approaches

### A — Dual stack: Token Input + bridge on the surfaces that matter (recommended)

Install `@ui-sdk/react` + `@ui-sdk/core`. Keep `@workspace/ui` / shadcn. Replace the Ask composer with Token Input. Wire `createAgent` + `agentTools` into the existing `useChat` transport. Convert **note properties** (and later proposal Accept) to UI SDK so `act` can fill them. Mark commit controls with `data-agent-confirm`. Hide secrets with `data-agent-secret` / `data-agent-hidden` (Clerk, recovery, API keys).

**For:** Matches Hono-owns-models. Proves the “agent uses the page” loop on a small surface. Human win (Token Input) ships even if the bridge is flaky. Reversible (beta). Does not throw away `feat/chat-refine` transcript work.

**Against:** Two component systems. Note body still not agent-operable. Must style Token Input to look like Noema.

### B — Rebuild the shell in UI SDK

Replace shadcn Sidebar, tabs, panes, chat thread with UI SDK Command, Tabs, Resizable, Scroll Area, etc.

**For:** One kit; more of the page is in the snapshot.

**Against:** Conflicts with “hand-code the ShadCN Sidebar.” Beta blast radius. Transcript patterns (MessageScroller, Trace) already work. Months of restyle for little extra agent value if the assistant’s job is notes + properties + review, not chrome.

### C — Bridge only, no new components

Add `createAgent` and hope the assistant can drive today’s shadcn Inputs.

**For:** Tiny diff.

**Against:** Snapshot is empty. The docs are explicit: a plain input is not a component. This does not work.

**Recommendation:** **A.**

## Design

### Architecture

```
Person ──► Token Input (Ask bar) ──► useChat ──► Hono streamText
                                              │
                                              ├─ server tools (read_note, …)
                                              └─ agentTools without execute
                                                    │
                                                    ▼  UI message stream
                                              onToolCall in the browser
                                                    │
                                                    ▼
                                              createAgent()
                                                 snapshot / act / query
                                                    │
                                                    ▼
                              UI SDK controls on the page
                              (note type, tags, Accept, composer tokens)
                                                    │
                              data-agent-confirm ──► person ──► allow()
```

### Composer (human path)

- Replace `ChatComposer`’s textarea with `TokenInput` + `TokenInputEditor`.
- Trigger Menu: `@` → notes (and later chats/artifacts); `/` → commands. Deterministic routing stays first, as the brief already locked.
- File tokens from attach / paste. Model can remain a Token Input token or the existing dropdown — pick one control, do not show both.
- `submitShortcut: "enter"` (Shift+Enter newline) to match current behavior.
- Value is `TokenInputValue` (text + tokens). Sending to Hono still produces a user `UIMessage`; tokens become `file` parts and/or metadata (`mentions: noteId[]`) so the server can scope context. Do not send a parallel undocumented format.

### Agent path

- Browser: one `createAgent({ allow })` for the signed-in shell.
- `allow`: refuse unknown actions; if `step.confirm`, show Noema UI (not `window.confirm`) and wait; abort with the chat Stop signal.
- Hono: merge `agentTools` into `streamText({ tools })` with no `execute`. Confirm `@ui-sdk/react/agent` is safe to import from Node (schemas only). If it pulls DOM, copy the three JSON schemas into `apps/server` and keep the client as source of truth.
- Client `useChat`: `sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls`; `onToolCall` dispatches to `agent.snapshot` / `act` / `query`.
- Instructions: prefer `act` on visible labelled controls for in-page edits (properties, chips, Accept). Use `read_note` / other server tools when the note is not on screen or the body is needed. Never `act` a commit control that lacks `data-agent-confirm`.

### What the assistant may operate (v1 of the bridge)

| Surface | Primitive | Agent action |
| --- | --- | --- |
| Ask bar | Token Input | `setValue` (tokens + text) — optional; person-owned by default, hide with `data-agent-hidden` if we do not want the model typing into the composer |
| Note type / status / tags | Field + Select / Combobox | `setValue` → still **provisional** until Accept |
| Accept / Dismiss proposal | Button | `press` with `data-agent-confirm` |
| Open note / focus pane | Button | `press` (no confirm) |

Default: **do not** let the agent type into the Ask bar (`data-agent-hidden` on the composer). The person owns the prompt. The agent owns **workspace controls**. Revisit if we want “rewrite my draft in the field.”

### Permissions map (product rule → UI SDK)

| Product rule | UI SDK mechanism |
| --- | --- |
| Commit only on accept | `data-agent-confirm` on Accept / save / delete |
| Provisional properties unused until accepted | `act` may set the control; Convex write stays `proposed` until Accept |
| Body edits via ghost blocks | Not in the bridge; Tiptap stays off-snapshot |
| Hide secrets | `data-agent-secret` / `data-agent-hidden` |
| Undo a proposal pass | `createHistory` + `undoSource("agent")` or `stageChanges().revert()` (experimental — use only after a spike) |

### Styling and packages

- Unstyled UI SDK parts; Tailwind + existing Noema tokens. No second visual language.
- Add via pnpm in `apps/web` (`@ui-sdk/react`, `@ui-sdk/core`). Do not put UI SDK in `packages/ui` until a second app needs it.
- Install the skill: `npx skills@latest add vercel-labs/ui --skill ui-sdk`. Point AGENTS.md at `node_modules/@ui-sdk/react/docs/llms.txt` and the core skill.
- React 19 is already satisfied.

### Testing the loop

Prove with the note-properties Select, not the whole shell:

1. Open a note, Ask Noema: “Mark this as a decision.”
2. Model `snapshot`s, sees “Note type”, `act`s `setValue` → `decision` (provisional).
3. Model `press`es Accept → `allow` shows confirm → person accepts → property commits.
4. Stop during `allow` aborts the step.

If that loop is slow or the beta bridge misfires, Token Input can still ship alone.

## Out of scope

- Replacing shadcn sidebar, tabs, Message, Trace, MessageScroller
- WebMCP / ChatGPT site tools against a logged-in Noema
- Tiptap body as a UI SDK primitive
- Replacing `read_note` (still needed when the note is not mounted)
- Migrating every `@workspace/ui` component
- Waterfall / Command / Resizable as a prerequisite

## Implementation slices (when approved)

1. **Install + skill + AGENTS.md note.** No UI change.
2. **Token Input composer** in rail + full chat. Human-only. Keep send → `UIMessage` contract.
3. **`createAgent` + client tools** on `useChat` / Hono, with `allow` always-deny except a debug Select. Prove snapshot/act round-trip.
4. **Note properties as UI SDK fields** + `data-agent-confirm` on Accept. The loop in “Testing.”
5. **History / `stageChanges` spike** for provisional preview; keep or drop based on beta quality.

Each slice ships without the next.

## Open questions

1. **May the agent type in the Ask bar?** Recommendation: no (`data-agent-hidden`). The person always authors the prompt.
2. **`agentTools` on Hono:** import from `@ui-sdk/react/agent` vs vendored schemas. Decide in slice 3 by trying the import in `apps/server`.
3. **Model token in Token Input vs dropdown.** Recommendation: keep the existing model dropdown for now; Token Input owns `@` / `/` / files.
4. **`stageChanges` vs Accept button.** Recommendation: `act` sets provisional values; Accept remains an explicit control with `data-agent-confirm`. Use `stageChanges` only if provisional styling is easier that way after a spike.
