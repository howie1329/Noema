# OpenUI intelligent answers Implementation Plan

December 18, 2026 · Planned · No runtime changes yet · Rechecked against master `50cfc4b`

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let Noema chat answer with interactive controls from a small component library, while ordinary writing stays Markdown and saved notes stay portable Markdown.

**Architecture:** Keep the current chat loop: `useChat` → Hono `/chat` → AI SDK `streamText` → Convex `messages.parts` → `MessagePartsRenderer`. Add OpenUI as the answer format. The server appends a generated OpenUI Lang prompt with `inlineMode`. The web app renders Markdown with `ChatMarkdown` and OpenUI Lang with `<Renderer />`. Clicks become the next user turn. Choices save as Markdown.

**Tech Stack:** Existing TanStack Start, Hono, AI SDK, Convex, Clerk, AI Gateway. New packages: `@openuidev/lang-core@1.3.1`, `@openuidev/react-lang@1.3.1`, and `@openuidev/cli@0.6.6` as a dev tool.

## Global Constraints

- Keep `/chat`, Convex history, Clerk auth, and AI Gateway. Do not add OpenUI Gateway or `THESYS_API_KEY`.
- Do not adopt `AgentInterface`, CopilotKit chat, or CopilotKit Open Intelligent UI.
- Note bodies stay Markdown. `/note-ask` and `/note-title` stay on the Markdown path.
- Existing chats remain readable. Markdown answers keep using `ChatMarkdown` in full chat and plain text in the inspector rail.
- Wrap `@workspace/ui` primitives. Do not import `@openuidev/react-ui` styles or `@openuidev/intelligent-ui-library` in the first slice.
- Reserve violet for AI affordances. Follow `DESIGN.md`.
- App code stays in `apps/web`. Agent prompt code stays in `apps/server`. Do not invent npm scripts. Do not commit secrets or lockfile changes unless a task adds the OpenUI packages.
- Set `OPENUI_TELEMETRY_DISABLED=1` or `DO_NOT_TRACK=1` in local and server env docs if OpenUI telemetry would otherwise run.

## Why this shape

ChatGPT Intelligent UI lets the model compose an answer from a component library, stream it, and keep writing as text when a written answer is enough. OpenUI is the open equivalent that can sit on Noema’s current AI SDK chat. The first slice covers the roadmap items already named in `docs/ROADMAP.md`: interactive questions, checklists, comparison tables, source cards, and saving choices as Markdown.

## What master changed after this plan

`50cfc4b` added note `@` mentions, `noteLinks`, and related notes in Details. Chat transport, `MessagePartsRenderer`, and save-as-note were unchanged, so the OpenUI architecture still holds. Source cards should emit the existing mention Markdown links. Search still indexes `messages.searchText`, so OpenUI answers still need a visible-text search update. Related notes already live in Details; chat source cards are a separate answer control and should not rebuild that panel. The chat `@` menu is still open and stays out of this slice.

## Out of scope

- Chat / Plan / Research mode switcher
- Web search, Firecrawl, Vault, and building the chat `@` mention menu
- Charts, maps, flashcards, sandboxed HTML
- Replacing the composer, thread list, or inspector
- Changing note editing, undo, or `@Noema` inline asks

## File map

| Path | Responsibility |
| --- | --- |
| `apps/web/src/lib/openui-library.tsx` | Noema OpenUI components wrapping `@workspace/ui` |
| `apps/web/src/lib/openui-library-spec.ts` | Optional CLI entry if `openui generate` cannot load TSX |
| `apps/server/src/openui.spec.json` | Generated library spec. Regenerated when the library changes |
| `apps/server/src/openui-prompt.ts` | Builds the OpenUI system prompt with `inlineMode: true` |
| `apps/server/src/chat.ts` | Appends the OpenUI prompt to existing chat instructions |
| `apps/web/src/lib/openui-message.ts` | Detects Markdown vs OpenUI Lang and extracts visible text |
| `apps/web/src/components/chat/openui-answer.tsx` | Renders one assistant answer with `<Renderer />` |
| `apps/web/src/components/chat/message-parts.tsx` | Branches assistant text between Markdown and OpenUI |
| `apps/web/src/components/chat/chat-message.tsx` | Passes send/action handlers into the renderer |
| `apps/web/src/components/chat/chat-thread.tsx` | Forwards `onOpenUiAction` from chat view and panel |
| `apps/web/src/components/shell/chat-view.tsx` | Sends OpenUI follow-ups through `sendMessage` |
| `apps/web/src/components/shell/chat-panel.tsx` | Same follow-up path in the inspector |
| `apps/web/src/lib/openui-action.ts` | Maps renderer actions to chat turns or safe URLs |
| `apps/web/src/lib/chat-messages.ts` | Copy/save/download use visible Markdown, not raw OpenUI Lang |
| `convex/messages.ts` | Search text uses visible labels for OpenUI answers |
| `DESIGN.md` | Records interactive answer defaults and rail behavior |
| `docs/ROADMAP.md` | Checks off the interactive-answer items once verified |

## Answer contract

Assistant text parts stay AI SDK `{ type: "text", text }`. The `text` value is one of:

1. Ordinary Markdown, including every message saved before this work.
2. Inline-mode output: Markdown prose plus one or more ` ```openui-lang ` fences.

`readAssistantAnswer(text)` returns:

```ts
type AssistantAnswer =
  | { kind: "markdown"; markdown: string }
  | {
      kind: "openui"
      markdown: string
      programs: string[]
    }
```

Rules:

- No `openui-lang` fence and no `root =` program → `markdown`.
- One or more ` ```openui-lang ` fences → `openui`. Text outside the fences is Markdown.
- A whole message that parses as OpenUI Lang with a `root` statement → `openui` with empty Markdown.
- Incomplete streaming fences stay hidden until the fence closes or the stream ends. If the stream ends with a broken fence, show the raw text as Markdown.

Copy, download, save-as-note, and search use `visibleAnswerText(text)`, which returns the Markdown prose plus a Markdown rendering of the OpenUI program: selected choices, checked items, table rows, and source titles. Raw `root = Choice(...)` never lands in a note.

## Component library, first slice

Root component: `Answer`.

| Component | Purpose | Saved Markdown |
| --- | --- | --- |
| `Markdown` | Written explanation inside an OpenUI answer | The Markdown body |
| `Choice` | Single or multiple selection | `- [x]` / `- [ ]` list under the prompt |
| `Checklist` | Checkable next steps | `- [x]` / `- [ ]` list |
| `Comparison` | Options as rows and criteria as columns | Markdown table |
| `SourceCard` | Title, excerpt, and note, chat, folder, or URL | `- [title](noema://note/<id>)` for workspace items, using the mention link format already stored in notes; `- [title](https://...)` for web sources, plus the excerpt |

Each component wraps existing `@workspace/ui` controls (`Button`, `Card`, `Select` or radio/checkbox patterns already in the workspace). Compact layout is required below 400px so the 340px inspector remains usable.

The model may answer with Markdown only. It uses OpenUI when a choice, checklist, comparison, or source card helps.

## Follow-up contract

`<Renderer onAction>` handles two events:

- `continue_conversation`: send a new user turn. Display `event.humanFriendlyMessage`. Send the model:

```
User clicked: {humanFriendlyMessage}
Form values: {JSON.stringify(event.formState ?? {})}
```

- `open_url`: open `event.params.url` only when it is `https:`, a same-origin Noema path, or a `noema://note|chat|folder/<id>` mention href. Open mention hrefs with `openMentionTarget` in `apps/web/src/lib/open-mention.ts`. Do not invent a second link format.

Ignore actions while `chatBusy` is true. Persist `event.formState` on the assistant message `metadata.openuiState` through the existing Convex message update path so a reload restores the controls.

---

### Task 1: Detect Markdown and OpenUI answers

**Files:**
- Create: `apps/web/src/lib/openui-message.ts`
- Test: `apps/web/src/lib/openui-message.test.ts`

**Interfaces:**
- Produces: `readAssistantAnswer(text: string): AssistantAnswer`
- Produces: `visibleAnswerText(text: string, state?: Record<string, unknown>): string`

- [ ] **Step 1: Write the failing test**

```ts
import assert from "node:assert/strict"
import { test } from "node:test"
import { readAssistantAnswer, visibleAnswerText } from "./openui-message"

test("plain Markdown stays Markdown", () => {
  assert.deepEqual(readAssistantAnswer("## Plan\n\nShip it."), {
    kind: "markdown",
    markdown: "## Plan\n\nShip it.",
  })
})

test("inline OpenUI fences split prose from programs", () => {
  const text = [
    "Pick a priority.",
    "",
    "```openui-lang",
    'root = Choice("Priority", ["Speed", "Quality"])',
    "```",
  ].join("\n")
  const answer = readAssistantAnswer(text)
  assert.equal(answer.kind, "openui")
  if (answer.kind !== "openui") return
  assert.equal(answer.markdown, "Pick a priority.")
  assert.equal(answer.programs.length, 1)
})

test("visible text never stores raw OpenUI Lang", () => {
  const text = '```openui-lang\nroot = Checklist("Next", ["Draft", "Review"])\n```'
  const visible = visibleAnswerText(text, { Next: ["Draft"] })
  assert.match(visible, /- \[x\] Draft/)
  assert.match(visible, /- \[ \] Review/)
  assert.doesNotMatch(visible, /root =/)
})
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `node --experimental-strip-types --test apps/web/src/lib/openui-message.test.ts`

Expected: FAIL because `openui-message.ts` does not exist.

- [ ] **Step 3: Implement detection and Markdown extraction**

Parse fences with a single regex. Treat unfenced `root =` programs as OpenUI only when the first non-empty line starts with `root =`. Convert known first-slice components to Markdown. Unknown programs fall back to the surrounding Markdown, or to a short “Interactive answer” line if there is no prose.

- [ ] **Step 4: Re-run the test and confirm it passes**

Run: `node --experimental-strip-types --test apps/web/src/lib/openui-message.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/openui-message.ts apps/web/src/lib/openui-message.test.ts
git commit -m "Detect Markdown and OpenUI chat answers"
```

---

### Task 2: Add the Noema OpenUI library and generated spec

**Files:**
- Create: `apps/web/src/lib/openui-library.tsx`
- Create: `apps/server/src/openui.spec.json`
- Modify: `apps/web/package.json`
- Modify: `apps/server/package.json`
- Modify: root `package.json` only if the CLI belongs at the workspace root
- Test: `apps/web/src/lib/openui-library.test.tsx`

**Interfaces:**
- Produces: `noemaLibrary` from `createLibrary({ root: "Answer", components: [...] })`
- Produces: `apps/server/src/openui.spec.json` from `pnpm dlx @openuidev/cli@0.6.6 generate apps/web/src/lib/openui-library.tsx --spec --out apps/server/src/openui.spec.json`

- [ ] **Step 1: Install current OpenUI packages**

```bash
pnpm add @openuidev/react-lang@1.3.1 --filter web
pnpm add @openuidev/lang-core@1.3.1 --filter server
```

Do not add `@openuidev/react-ui` or `@openuidev/intelligent-ui-library`.

- [ ] **Step 2: Write the failing library render test**

Render `Choice` and `Checklist` with `renderToStaticMarkup` through `<Renderer />` and assert the prompt and option labels appear.

- [ ] **Step 3: Implement the five first-slice components**

Use `defineComponent` and Zod 4 schemas. `Answer` stacks Markdown and child components. `Choice` supports `mode: "single" | "multiple"`. Keep labels at 13–14px to match chat.

- [ ] **Step 4: Generate the spec and commit it**

```bash
pnpm dlx @openuidev/cli@0.6.6 generate apps/web/src/lib/openui-library.tsx --spec --out apps/server/src/openui.spec.json --no-telemetry
```

If the CLI cannot load the TSX library, add `apps/web/src/lib/openui-library-spec.ts` that re-exports the library for generation.

- [ ] **Step 5: Run the library test, typecheck, and commit**

```bash
node --experimental-strip-types --test apps/web/src/lib/openui-library.test.tsx
pnpm typecheck
git add apps/web/src/lib/openui-library.tsx apps/web/src/lib/openui-library.test.tsx apps/server/src/openui.spec.json apps/web/package.json apps/server/package.json pnpm-lock.yaml
git commit -m "Add Noema OpenUI answer components"
```

---

### Task 3: Teach `/chat` to write OpenUI when it helps

**Files:**
- Create: `apps/server/src/openui-prompt.ts`
- Modify: `apps/server/src/chat.ts`
- Test: `apps/server/src/openui-prompt.test.ts`

**Interfaces:**
- Consumes: `apps/server/src/openui.spec.json`
- Produces: `buildOpenUiInstructions(): string`

- [ ] **Step 1: Write the failing prompt test**

```ts
import assert from "node:assert/strict"
import { test } from "node:test"
import { buildOpenUiInstructions } from "./openui-prompt.ts"

test("OpenUI instructions keep Markdown answers available", () => {
  const prompt = buildOpenUiInstructions()
  assert.match(prompt, /inlineMode|Markdown/i)
  assert.match(prompt, /Choice/)
  assert.match(prompt, /Checklist/)
  assert.match(prompt, /Comparison/)
  assert.match(prompt, /SourceCard/)
})
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `node --experimental-strip-types --test apps/server/src/openui-prompt.test.ts`

Expected: FAIL

- [ ] **Step 3: Build the prompt locally**

```ts
import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core"
import library from "./openui.spec.json"

export function buildOpenUiInstructions(): string {
  return generateSystemPrompt({
    library: library as LibrarySpec,
    promptOptions: {
      inlineMode: true,
      preamble:
        "You are Noema. Answer in Markdown unless a choice, checklist, comparison, or source card helps the person decide.",
      additionalRules: [
        "Keep ordinary explanations, drafts, and summaries in Markdown.",
        "When you emit OpenUI Lang, wrap it in a ```openui-lang fence.",
        "Do not invent note IDs or URLs for SourceCard. Workspace sources use the existing mention href `noema://note|chat|folder/<id>`.",
      ],
    },
  })
}
```

Do not pass `cloud: true`.

- [ ] **Step 4: Append the prompt in `apps/server/src/chat.ts`**

Keep the current Markdown instruction. Append `buildOpenUiInstructions()` after note and project context. Leave `/note-ask` unchanged.

- [ ] **Step 5: Re-run the prompt test and commit**

```bash
node --experimental-strip-types --test apps/server/src/openui-prompt.test.ts
git add apps/server/src/openui-prompt.ts apps/server/src/openui-prompt.test.ts apps/server/src/chat.ts
git commit -m "Add OpenUI instructions to chat turns"
```

---

### Task 4: Render OpenUI answers in the existing thread

**Files:**
- Create: `apps/web/src/components/chat/openui-answer.tsx`
- Modify: `apps/web/src/components/chat/message-parts.tsx`
- Modify: `apps/web/src/components/chat/full-chat.test.tsx`
- Test: `apps/web/src/components/chat/openui-answer.test.tsx`

**Interfaces:**
- Consumes: `readAssistantAnswer`, `noemaLibrary`
- Produces: `<OpenUiAnswer text isStreaming surface />`

- [ ] **Step 1: Write the failing render tests**

Keep the existing full-chat Markdown test. Add:

- Markdown `**Release**` still renders `<strong>Release</strong>` in full chat.
- An `openui-lang` fence with `Choice` renders the option labels.
- The inspector rail still shows Markdown as plain text, and still renders OpenUI controls.

- [ ] **Step 2: Run the tests and confirm the new ones fail**

Run: `node --experimental-strip-types --test apps/web/src/components/chat/full-chat.test.tsx apps/web/src/components/chat/openui-answer.test.tsx`

- [ ] **Step 3: Render Markdown first, then each OpenUI program**

`AssistantTextPart` calls `readAssistantAnswer`. Markdown uses the current `ChatMarkdown` / rail plain-text path. OpenUI programs render through `<Renderer library={noemaLibrary} isStreaming={...} />`. Pass `isStreaming` from the current assistant message status.

- [ ] **Step 4: Re-run the tests and confirm they pass**

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/chat/openui-answer.tsx apps/web/src/components/chat/openui-answer.test.tsx apps/web/src/components/chat/message-parts.tsx apps/web/src/components/chat/full-chat.test.tsx
git commit -m "Render OpenUI answers in chat"
```

---

### Task 5: Turn control clicks into the next chat turn

**Files:**
- Modify: `apps/web/src/components/chat/chat-message.tsx`
- Modify: `apps/web/src/components/chat/chat-thread.tsx`
- Modify: `apps/web/src/components/chat/message-parts.tsx`
- Modify: `apps/web/src/components/shell/chat-view.tsx`
- Modify: `apps/web/src/components/shell/chat-panel.tsx`
- Create: `apps/web/src/lib/openui-action.ts`
- Test: `apps/web/src/lib/openui-action.test.ts`

**Interfaces:**
- Produces: `toOpenUiFollowUp(event: ActionEvent): { display: string; content: string } | { openUrl: string } | null`

- [ ] **Step 1: Write the failing action test**

Assert that a `continue_conversation` event becomes a display label plus a model message containing form values. Assert that `javascript:alert(1)` is rejected, `https://example.com` is accepted, and `noema://note/<id>` is accepted as a mention href.

- [ ] **Step 2: Implement `toOpenUiFollowUp` and thread it through the chat surfaces**

`ChatView` and `ChatPanel` already own `sendMessage`. Pass:

```ts
onOpenUiAction={(event) => {
  const followUp = toOpenUiFollowUp(event)
  if (!followUp || busy) return
  if ("openUrl" in followUp) {
    if (followUp.openUrl.startsWith("noema://")) {
      // Resolve with parseMentionHref and openMentionTarget. Do not window.open a mention href.
      return
    }
    window.open(followUp.openUrl, "_blank", "noopener,noreferrer")
    return
  }
  void sendMessage({ text: followUp.content })
}}
```

Show `followUp.display` only if the product later wants a distinct bubble. The first slice can send `followUp.content` as the user text so history stays one string.

- [ ] **Step 3: Persist form state on the assistant message**

On `onStateUpdate`, write `metadata.openuiState` for that `uiId`. On reload, pass it to `<Renderer initialState={...} />`. Use the existing Convex message update mutation. Do not add a new table.

- [ ] **Step 4: Run the action test and commit**

```bash
node --experimental-strip-types --test apps/web/src/lib/openui-action.test.ts
git add apps/web/src/lib/openui-action.ts apps/web/src/lib/openui-action.test.ts apps/web/src/components/chat/chat-message.tsx apps/web/src/components/chat/chat-thread.tsx apps/web/src/components/chat/message-parts.tsx apps/web/src/components/shell/chat-view.tsx apps/web/src/components/shell/chat-panel.tsx convex/messages.ts
git commit -m "Send OpenUI control actions as chat turns"
```

---

### Task 6: Copy, save, download, and search visible Markdown

**Files:**
- Modify: `apps/web/src/lib/chat-messages.ts`
- Modify: `apps/web/src/components/chat/assistant-message-actions.tsx`
- Modify: `convex/messages.ts`
- Test: `apps/web/src/lib/chat-messages.test.ts`
- Test: existing Convex message tests if present, otherwise add `convex/messages.openui.test.ts`

**Interfaces:**
- Consumes: `visibleAnswerText`
- Changes: `textFromParts` returns visible Markdown for assistant OpenUI answers

- [ ] **Step 1: Write the failing tests**

`textFromParts` on an OpenUI checklist returns checked Markdown. Convex `visibleText` stores that same visible text, not `root =`.

- [ ] **Step 2: Route copy, download, and save-as-note through visible text**

`SaveResponse` already writes `text` into a note body. After this change that text is Markdown.

- [ ] **Step 3: Update Convex search text**

`visibleText` in `convex/messages.ts` currently joins raw text parts. For assistant messages, convert OpenUI answers with the same visible-text helper. Keep the helper in a Convex-safe module with no React import. Put the shared converter in `convex/lib/openui_visible_text.ts` and import it from the web helper if that stays simple; otherwise duplicate the fence parser in Convex and cover both with tests.

- [ ] **Step 4: Run tests and commit**

```bash
node --experimental-strip-types --test apps/web/src/lib/chat-messages.test.ts
git add apps/web/src/lib/chat-messages.ts apps/web/src/lib/chat-messages.test.ts apps/web/src/components/chat/assistant-message-actions.tsx convex/messages.ts convex/lib/openui_visible_text.ts
git commit -m "Save OpenUI answers as Markdown"
```

---

### Task 7: Design, docs, and browser verification

**Files:**
- Modify: `DESIGN.md`
- Modify: `docs/ROADMAP.md`
- Modify: `docs/PRODUCT_BRIEF.md` only if the shipped behavior needs a one-line current-state update

- [ ] **Step 1: Record the chat rule in `DESIGN.md`**

Interactive answers use workspace controls, stay readable in the 340px inspector, keep keyboard access, and fall back to Markdown. Violet remains reserved for AI.

- [ ] **Step 2: Verify in the running app**

With `pnpm dev`:

1. Ask a writing question. The answer stays Markdown. Copy and save-as-note still work.
2. Ask “Help me choose between speed and quality.” A `Choice` appears. Selecting an option continues the chat.
3. Ask for a checklist. Checking items survives reload.
4. Open the same chat in the inspector. Controls remain usable at rail width.
5. Reload an older Markdown chat. It still renders as Markdown.
6. Search for a word that appears only in a choice label. The chat is found.
7. Save the interactive answer as a note. The note body is Markdown, not OpenUI Lang.
8. Save an answer that cites a note. The saved note contains a `noema://note/<id>` mention link, and opening it from the note still works.
9. Repeat the main path in dark theme.

- [ ] **Step 3: Run repo checks**

```bash
pnpm lint
pnpm typecheck
```

- [ ] **Step 4: Check the roadmap boxes that this slice actually ships**

Mark only:

- Render interactive questions with single and multiple selections
- Add checklists, comparison tables, source cards and document previews — check source cards; leave document previews open unless they shipped
- Let people revise interactive plans and save their choices as portable Markdown

- [ ] **Step 5: Commit**

```bash
git add DESIGN.md docs/ROADMAP.md docs/PRODUCT_BRIEF.md
git commit -m "Document OpenUI interactive chat answers"
```

## Verification notes

This plan does not include a live model check. A passing unit test does not prove that `openai/gpt-4.1-mini` will emit valid OpenUI Lang. Task 7 is the first live check. If the model writes OpenUI Lang without fences, Task 1’s `root =` fallback covers it. If the model ignores the library, tighten `additionalRules` and add one example per component before adding more components.

## Later, after this slice

- Document previews and citation chips
- Plan and Research composer modes
- Optional charts
- A sandboxed HTML escape hatch only if a request cannot be composed from the library
