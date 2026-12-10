# Note-scoped chat open Implementation Plan

Status: implemented. Historical plan, not a description of the current app.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Opening a note-scoped chat shows the note in main and the chat in the Ask Noema rail, with an explicit expand/collapse path to full-width chat.

**Architecture:** Keep the existing shell split (`focusedId` for main, `panelChatId` + `chatOpen` for the rail). Branch `selectChat` / `selectTab` on whether the chat’s `noteId` still exists in the workspace. Track `returnNoteId` only while a note-scoped chat is expanded in main. Pure staging helpers live in `panel-chat.ts` so shell logic stays thin.

**Tech Stack:** TanStack Start React shell (`apps/web`), Convex `chats.noteId`, existing `ChatPanel` / `ChatView` / `MainArea`.

## Global Constraints

- Spec: [`docs/superpowers/specs/2026-12-01-note-scoped-chat-open-design.md`](../specs/2026-12-01-note-scoped-chat-open-design.md)
- No schema or agent-server changes
- No context chip / model-context changes (still 0.3)
- App UI in `apps/web`; reuse `@workspace/ui` controls
- Do not invent npm scripts; do not commit secrets
- Prefer helpers in `panel-chat.ts` over growing `workspace-shell.tsx` further without extraction

## File map

| Path | Responsibility |
| --- | --- |
| `apps/web/src/lib/panel-chat.ts` | Staging helpers: usable note for a chat; sidebar active chat id |
| `apps/web/src/lib/panel-chat.test.ts` | Node built-in tests for those helpers |
| `apps/web/src/components/shell/workspace-shell.tsx` | Open/expand/collapse navigation + clear expand state |
| `apps/web/src/components/shell/chat-panel.tsx` | Panel header Expand control |
| `apps/web/src/components/shell/main-area.tsx` | “Back to note” when expanded |
| `apps/web/src/components/shell/app-sidebar.tsx` | Active chat highlight uses shell-provided id (panel or main) |

---

### Task 1: Staging helpers + tests

**Files:**
- Modify: `apps/web/src/lib/panel-chat.ts`
- Create: `apps/web/src/lib/panel-chat.test.ts`

**Interfaces:**
- Consumes: `Doc<"chats">`, `Id<"notes">`, `Id<"chats">` from Convex data model
- Produces:
  - `stagingNoteIdForChat(chat, noteTitleById): Id<"notes"> | null`
  - `sidebarActiveChatId(panelChatId, focusedChatId): Id<"chats"> | null`

- [ ] **Step 1: Write the failing tests**

Create `apps/web/src/lib/panel-chat.test.ts`:

```ts
import assert from "node:assert/strict"
import { describe, it } from "node:test"

import type { Doc, Id } from "@convex/_generated/dataModel"

import {
  sidebarActiveChatId,
  stagingNoteIdForChat,
} from "./panel-chat.ts"

function chat(partial: {
  _id: string
  noteId?: string
}): Doc<"chats"> {
  return {
    _id: partial._id as Id<"chats">,
    _creationTime: 0,
    userId: "users_1" as Id<"users">,
    title: "Chat",
    pinned: false,
    modelId: "openai/gpt-4.1-mini",
    noteId: partial.noteId as Id<"notes"> | undefined,
    updatedAt: 0,
  }
}

describe("stagingNoteIdForChat", () => {
  it("returns noteId when the note exists in the workspace map", () => {
    const noteId = "notes_1"
    const result = stagingNoteIdForChat(chat({ _id: "chats_1", noteId }), {
      [noteId]: "Edges schema",
    })
    assert.equal(result, noteId)
  })

  it("returns null when chat has no noteId", () => {
    const result = stagingNoteIdForChat(chat({ _id: "chats_1" }), {
      notes_1: "Edges schema",
    })
    assert.equal(result, null)
  })

  it("returns null when noteId is missing from the workspace map", () => {
    const result = stagingNoteIdForChat(
      chat({ _id: "chats_1", noteId: "notes_missing" }),
      { notes_1: "Edges schema" },
    )
    assert.equal(result, null)
  })

  it("returns null when chat is undefined", () => {
    assert.equal(stagingNoteIdForChat(undefined, { notes_1: "X" }), null)
  })
})

describe("sidebarActiveChatId", () => {
  it("prefers the panel chat when present", () => {
    assert.equal(
      sidebarActiveChatId("chats_panel" as Id<"chats">, "chats_main" as Id<"chats">),
      "chats_panel",
    )
  })

  it("falls back to the main-focused chat", () => {
    assert.equal(
      sidebarActiveChatId(null, "chats_main" as Id<"chats">),
      "chats_main",
    )
  })

  it("returns null when neither is set", () => {
    assert.equal(sidebarActiveChatId(null, null), null)
  })
})
```

- [ ] **Step 2: Run tests and confirm they fail**

Run:

```bash
node --experimental-strip-types --test apps/web/src/lib/panel-chat.test.ts
```

Expected: FAIL (exports missing / not a function).

- [ ] **Step 3: Implement helpers**

Update `apps/web/src/lib/panel-chat.ts` to keep `panelChatIdForNote` and add:

```ts
import type { Doc, Id } from "@convex/_generated/dataModel"

/**
 * Right-rail chat id valid for the current main focus.
 * With a note focused: only chats attached to that note.
 * Without a note: no live thread in the rail (picker/empty only).
 */
export function panelChatIdForNote(
  focusedNoteId: Id<"notes"> | null,
  panelChatId: Id<"chats"> | null,
  chatsById: Record<Id<"chats">, Doc<"chats">>,
): Id<"chats"> | null {
  if (!panelChatId || !focusedNoteId) {
    return null
  }
  const chat = chatsById[panelChatId]
  if (!chat || chat.noteId !== focusedNoteId) {
    return null
  }
  return panelChatId
}

/** Note to stage in main when opening a chat into the rail, if still present. */
export function stagingNoteIdForChat(
  chat: Doc<"chats"> | undefined,
  noteTitleById: Record<string, string>,
): Id<"notes"> | null {
  if (!chat?.noteId) return null
  if (!(chat.noteId in noteTitleById)) return null
  return chat.noteId
}

/** Chats-mode highlight: rail thread wins over main-focused chat. */
export function sidebarActiveChatId(
  panelChatId: Id<"chats"> | null,
  focusedChatId: Id<"chats"> | null,
): Id<"chats"> | null {
  return panelChatId ?? focusedChatId
}
```

- [ ] **Step 4: Re-run tests**

Run:

```bash
node --experimental-strip-types --test apps/web/src/lib/panel-chat.test.ts
```

Expected: PASS (all tests).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/lib/panel-chat.ts apps/web/src/lib/panel-chat.test.ts
git commit -m "$(cat <<'EOF'
feat(web): add helpers for note-scoped chat staging

EOF
)"
```

---

### Task 2: Open note-scoped chats into note + rail

**Files:**
- Modify: `apps/web/src/components/shell/workspace-shell.tsx`
- Modify: `apps/web/src/components/shell/app-sidebar.tsx` — no API change; shell passes the computed active id into the existing `focusedChatId` prop

**Interfaces:**
- Consumes: `stagingNoteIdForChat`, `sidebarActiveChatId`, `panelChatIdForNote`
- Produces: `selectChat` / `selectTab` behavior per spec; sidebar highlight via `sidebarActiveChatId(effectivePanelChatId, focusedChatId)`

- [ ] **Step 1: Update `selectChat`**

In `workspace-shell.tsx`, import `stagingNoteIdForChat` and `sidebarActiveChatId`. Replace `selectChat` with:

```ts
const selectChat = useCallback(
  (chatId: Id<"chats">) => {
    const chat = chatsById[chatId]
    const noteId = stagingNoteIdForChat(chat, noteTitleById)
    if (noteId) {
      setReturnNoteId(null)
      setFocusedId(noteId)
      setPanelChatId(chatId)
      setChatOpen(true)
      return
    }
    setReturnNoteId(null)
    setFocusedId(chatId)
    setPanelChatId(null)
    setChatOpen(false)
  },
  [chatsById, noteTitleById],
)
```

Add state near `panelChatId` (used fully in Task 3; declare now so open paths clear it):

```ts
const [returnNoteId, setReturnNoteId] = useState<Id<"notes"> | null>(null)
```

- [ ] **Step 2: Update `selectTab` for chat tabs**

When the tab is a chat with a stagable note, treat it like opening that chat into the rail (default), not full-width — full-width is Expand-only. When the tab is a workspace chat, keep today’s main focus:

```ts
const selectTab = useCallback(
  (itemId: string) => {
    if (isChatId(itemId, chatTitleById, chats)) {
      selectChat(itemId)
      return
    }
    setReturnNoteId(null)
    setFocusedId(itemId)
  },
  [chatTitleById, chats, selectChat],
)
```

- [ ] **Step 3: Pass sidebar active chat id**

Compute:

```ts
const activeChatId = useMemo(
  () => sidebarActiveChatId(effectivePanelChatId, focusedChatId),
  [effectivePanelChatId, focusedChatId],
)
```

Pass `focusedChatId={activeChatId}` into `AppSidebar` (keep the prop name; value becomes panel-or-main). Leave `MainArea` on the real `focusedChatId` so main chrome still keys off the main pane only.

- [ ] **Step 4: Typecheck**

Run:

```bash
pnpm --filter web typecheck
```

Expected: PASS (no new errors from these edits).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/shell/workspace-shell.tsx apps/web/src/components/shell/app-sidebar.tsx
git commit -m "$(cat <<'EOF'
feat(web): open note-scoped chats on the note with the rail

EOF
)"
```

---

### Task 3: Expand / collapse handlers in the shell

**Files:**
- Modify: `apps/web/src/components/shell/workspace-shell.tsx`

**Interfaces:**
- Consumes: `returnNoteId` state from Task 2; `stagingNoteIdForChat`; `effectivePanelChatId`
- Produces:
  - `expandPanelChat(): void`
  - `collapseExpandedChat(): void`
  - `isChatExpanded`: `boolean` (`returnNoteId !== null && focusedChatId !== null`)

- [ ] **Step 1: Implement expand**

```ts
const expandPanelChat = useCallback(() => {
  if (!effectivePanelChatId) return
  const chat = chatsById[effectivePanelChatId]
  const noteId = stagingNoteIdForChat(chat, noteTitleById)
  if (!noteId) return
  setReturnNoteId(noteId)
  setFocusedId(effectivePanelChatId)
  setPanelChatId(null)
  setChatOpen(false)
}, [chatsById, effectivePanelChatId, noteTitleById])
```

- [ ] **Step 2: Implement collapse**

```ts
const collapseExpandedChat = useCallback(() => {
  if (!returnNoteId || !focusedChatId) return
  const chatId = focusedChatId
  setOpenTabs((tabs) => {
    const next = tabs.filter((tab) => tab.itemId !== chatId)
    return next.length > 0 ? next : [createOpenTab(returnNoteId)]
  })
  setFocusedId(returnNoteId)
  setPanelChatId(chatId)
  setChatOpen(true)
  setReturnNoteId(null)
}, [focusedChatId, returnNoteId])
```

- [ ] **Step 3: Clear expand on navigate-away and delete**

After `focusedId` changes away from the expanded chat, drop `returnNoteId`:

```ts
useEffect(() => {
  if (!returnNoteId) return
  if (focusedChatId) return
  setReturnNoteId(null)
}, [focusedChatId, returnNoteId])
```

In `deleteChat`, also `setReturnNoteId(null)` when deleting (alongside clearing `panelChatId`).

- [ ] **Step 4: Typecheck**

Run:

```bash
pnpm --filter web typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/components/shell/workspace-shell.tsx
git commit -m "$(cat <<'EOF'
feat(web): add expand and collapse for note-scoped chats

EOF
)"
```

---

### Task 4: Panel header Expand control

**Files:**
- Modify: `apps/web/src/components/shell/chat-panel.tsx`
- Modify: `apps/web/src/components/shell/workspace-shell.tsx` (pass `onExpand`)

**Interfaces:**
- Consumes: `onExpand?: () => void` from shell (`expandPanelChat`)
- Produces: Expand button visible only for note-scoped live panel chats

- [ ] **Step 1: Thread `onExpand` through `ChatPanel` → `LiveChatPanel` → `ChatHeader`**

Add optional `onExpand?: () => void` to `ChatPanelProps`. Pass it into `LiveChatPanel` only when the live chat is note-scoped for the focused note:

```tsx
onExpand={
  panelChat &&
  focusedNoteId &&
  panelChat.noteId === focusedNoteId
    ? onExpand
    : undefined
}
```

In `ChatHeader`, import `Maximize2` from `lucide-react` and add an Expand control before back/close, `aria-label="Expand chat"`, only if `onExpand` is defined:

```tsx
{onExpand ? (
  <Button
    type="button"
    variant="ghost"
    size="icon-xs"
    className="size-6 text-muted-foreground"
    onClick={onExpand}
    aria-label="Expand chat"
  >
    <Maximize2 className="size-3" />
  </Button>
) : null}
```

- [ ] **Step 2: Wire from shell**

```tsx
<ChatPanel
  ...
  onExpand={expandPanelChat}
/>
```

- [ ] **Step 3: Typecheck**

Run:

```bash
pnpm --filter web typecheck
```

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/shell/chat-panel.tsx apps/web/src/components/shell/workspace-shell.tsx
git commit -m "$(cat <<'EOF'
feat(web): add expand control to note-scoped chat panel

EOF
)"
```

---

### Task 5: Main “Back to note” chrome

**Files:**
- Modify: `apps/web/src/components/shell/main-area.tsx`
- Modify: `apps/web/src/components/shell/workspace-shell.tsx`

**Interfaces:**
- Consumes: `onCollapseExpandedChat?: () => void`, `showBackToNote: boolean` from shell
- Produces: Visible “Back to note” control in main header when expanded

- [ ] **Step 1: Extend `MainAreaProps`**

```ts
showBackToNote?: boolean
onBackToNote?: () => void
```

In the main header actions cluster (near Ask Noema / share), when `showBackToNote` and `onBackToNote`:

```tsx
{showBackToNote && onBackToNote ? (
  <Button
    type="button"
    variant="ghost"
    size="xs"
    className="h-6 gap-1 px-1.5 text-muted-foreground"
    onClick={onBackToNote}
  >
    <ChevronLeft className="size-3.5" />
    Back to note
  </Button>
) : null}
```

(`ChevronLeft` is already imported in `main-area.tsx`.)

- [ ] **Step 2: Pass props from shell**

```tsx
showBackToNote={Boolean(returnNoteId && focusedChatId)}
onBackToNote={collapseExpandedChat}
```

- [ ] **Step 3: Typecheck**

Run:

```bash
pnpm --filter web typecheck
```

Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add apps/web/src/components/shell/main-area.tsx apps/web/src/components/shell/workspace-shell.tsx
git commit -m "$(cat <<'EOF'
feat(web): add back-to-note when note-scoped chat is expanded

EOF
)"
```

---

### Task 6: Verify end-to-end

**Files:**
- None (verification only)

- [ ] **Step 1: Run automated checks**

```bash
node --experimental-strip-types --test apps/web/src/lib/panel-chat.test.ts
pnpm --filter web typecheck
pnpm --filter web lint
```

Expected: tests PASS; typecheck PASS; lint clean for touched files.

- [ ] **Step 2: Manual smoke (dev app)**

With `pnpm dev` (and Convex/auth as you normally run):

1. From Chats, open a **note-scoped** chat → note in main, that chat in rail, Chats row still active.
2. From Chats, open a **workspace** chat → full `ChatView` in main, rail closed.
3. On a note-scoped rail chat, click **Expand** → chat full-width, rail closed, **Back to note** visible.
4. Click **Back to note** → same note in main, same chat in rail; chat tab from expand is gone.
5. Expand, then switch to another note/tab → expand state clears (no stale Back to note).
6. If possible, open a chat whose note was deleted → main chat fallback, no broken rail staging.

- [ ] **Step 3: Commit only if verification fixed anything; otherwise stop**

If Step 1–2 required fixes, commit those fixes with a message that matches the fix. If nothing changed, do not create an empty commit.

---

## Spec coverage check

| Spec requirement | Task |
| --- | --- |
| Note-scoped open → note + rail | Task 2 |
| Workspace open → main chat | Task 2 |
| Tabs: note tab for note-scoped; chat tab for workspace | Task 2 (+ collapse removes expand chat tab in Task 3) |
| Sidebar highlight panel or main | Task 1 helpers + Task 2 |
| Expand from panel header | Tasks 3–4 |
| Collapse / Back to note | Tasks 3, 5 |
| Missing note fallback | Task 1 + Task 2 `selectChat` |
| Clear expand on navigate-away / delete | Task 3 |
| No schema / context chip | Global constraints |
