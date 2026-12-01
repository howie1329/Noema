# Note-scoped chat open — design

Date: 2026-12-01  
Status: approved (navigation + expand/collapse)

## Goal

When a user opens a chat that is scoped to a note, they should immediately see that note in the main pane and the chat in the right Ask Noema rail — so scope is spatial, not only a label. Prefer the rail by default; allow an explicit expand to full-width chat with a path back to note + rail.

## Problem

Today:

- Creating a note-scoped chat already opens the rail on the focused note.
- Selecting an existing note-scoped chat from Chats always focuses the chat in main and closes the rail, so the linked note is not visible and scope is unclear.
- Main `ChatView` has no scope chrome; the panel already shows a scope badge.

## Locked decisions

| Decision | Choice |
| --- | --- |
| Default for note-scoped open | Note in main + chat in right rail |
| Workspace (no `noteId`) open | Unchanged: chat in main, rail closed |
| Full-width for note-scoped | Explicit Expand in panel header only (not the default from history) |
| After expand | Main shows that chat; rail closes so the thread is not duplicated |
| Return path | Collapse / “Back to note” restores note in main + same chat in rail |
| Context chip / model context | Out of scope (still 0.3) |

## Opening behavior

| Open from | Chat type | Result |
| --- | --- | --- |
| Chats list / sidebar | `noteId` present and note still exists in workspace | Main → that note; open rail with that chat |
| Chats list / sidebar | No `noteId`, or note missing | Main → chat (`ChatView`); rail closed |
| Note + new chat / pick in rail | Note-scoped | Unchanged: stay on note, chat in rail |
| New chat with no note | Workspace | Unchanged: chat in main |

**Tabs:** Opening a note-scoped chat focuses or creates a **note** tab (not a chat tab). Opening a workspace chat focuses or creates a **chat** tab as today.

**Sidebar highlight:** In Chats mode, the active row is the chat currently in the rail **or** the chat focused in main, so note-scoped chats still read as selected when main shows the note.

## Expand / collapse

### Expand (panel header)

Shown only when the live panel chat is note-scoped.

1. Remember `returnNoteId` (= that chat’s `noteId`).
2. Focus the chat in main (`ChatView`).
3. Close the rail.

### Collapse / Back to note

Shown while a note-scoped chat is expanded in main.

1. Focus `returnNoteId` in main (re-open the note tab if needed).
2. Set panel chat to the same chat and open the rail.
3. Clear expand state.

Workspace chats have no expand/collapse; they already live in main.

**Chrome:** Expand sits in the panel header next to existing back/close actions. Collapse is a clear “Back to note” control in main chat chrome when expand state is active.

## Edge cases

| Case | Behavior |
| --- | --- |
| Note deleted / `noteId` missing from workspace | Fall back to main `ChatView`; do not stage on rail |
| Expand, then navigate elsewhere | Drop expand state; do not force-restore later |
| Expand, then delete that chat | Existing delete flow; clear panel + expand state |
| Close rail while on note (not expanded) | Unchanged: note stays; chat closes |
| Collapse but note tab was closed | Re-focus the note (re-open tab if needed), then open rail |

Panel scope badge stays as today (`Scoped to {note}` / title / Workspace).

## Implementation surface

No schema or agent-server changes.

| Area | Change |
| --- | --- |
| `apps/web/src/components/shell/workspace-shell.tsx` | `selectChat` / `selectTab` branch on usable `noteId`; expand state (`returnNoteId` while main shows that note-scoped chat); expand/collapse handlers; clear on navigate-away / delete; sidebar active chat = panel or main-focused chat |
| `apps/web/src/components/shell/chat-panel.tsx` | Header Expand for note-scoped live chat |
| `apps/web/src/components/shell/main-area.tsx` | “Back to note” in main chrome when expand state is active (pass handler from shell); leave `ChatView` free of shell navigation |
| `apps/web/src/lib/panel-chat.ts` | Helpers such as `noteIdForPanelStaging(chat, notesById)` so shell open/expand logic stays thin |

## Out of scope

- Context chip to add/remove notes, chats, or artifacts
- Changing what the model receives (prompt / tools)
- Project-scoped chats
- Redesigning empty-state copy in `ChatView` beyond what’s needed for Back to note

## Done when

1. Opening a note-scoped chat from Chats shows the note in main and that chat in the rail.
2. Opening a workspace chat still opens full-width in main.
3. Expand → full chat in main, rail closed; Collapse → note + same chat in rail.
4. Missing/deleted note falls back to main chat without a broken navigation state.
