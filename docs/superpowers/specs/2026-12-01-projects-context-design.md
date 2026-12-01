# Projects and context (0.3) — Design

Date: 2026-12-01  
Status: Approved for implementation planning  
Source: grill-with-docs session (0.3 roadmap slice B)

## Goal

Introduce **projects** as the container for one effort: assign notes and chats to at most one project, open a **project home** in the main shell, and make **project chat** feel scoped before the full context chip ships. Split delivery into **0.3a** (data + assignment + sidebar) and **0.3b** (project home + minimal agent context).

## Decisions

| Topic | Decision |
| --- | --- |
| Ship boundary | **0.3b** bar: project home + assignment UX + minimal agent injection; **not** context chip, artifacts, `@` citations, or project agent tools |
| Project fields | `name` (required, trimmed, duplicates allowed), optional `instructions` (markdown/text), `archived` boolean, `updatedAt` |
| Membership | At most **one** optional `projectId` per note and per chat; unset = **loose** |
| Chat scope | Note-scoped chat stores **`projectId` + `noteId`** when note is in a project; project home “New chat” stores **`projectId` only** |
| Note project change | When a note’s `projectId` changes, **update `projectId` on chats** that are note-scoped to that note (`noteId` match) |
| Create project | **Sidebar “New project”** + empty-state on project home when no projects exist |
| Archive | Archived projects in a **collapsed “Archived”** section at sidebar bottom; not in main Projects list |
| Assign note | **Project** on note properties panel + **Add existing note** on project home (**loose notes only** in 0.3) |
| Move chat | Chat header/menu **project** control (same pattern as note) |
| Open project | **Project tab**; top pane = **project home** (not sidebar-only) |
| Instructions UI | Compact **metadata strip** on project home (like note properties), autosave |
| Project home lists | **Recent notes** / **Recent chats**: top **8** by `updatedAt` within that `projectId` |
| Sidebar | Live **Projects** list; **no global Favorites** in 0.3 (pins on project home later) |
| Agent context (0.3b) | If chat has `projectId`, prepend **project name + instructions** to the agent request; no search, no chip UI |
| 0.4+ | Context chip, `search_workspace`, embeddings, full tool surface per PRODUCT_BRIEF |

## Data model

### `projects` table

```ts
projects: defineTable({
  userId: v.id("users"),
  name: v.string(),
  instructions: v.optional(v.string()),
  archived: v.boolean(),
  updatedAt: v.number(),
})
  .index("by_userId", ["userId"])
  .index("by_userId_and_archived_and_updatedAt", ["userId", "archived", "updatedAt"])
```

- `archived` defaults `false` on create.
- Names: required after trim; **duplicate names allowed** per user.

### `notes` and `chats`

Add optional `projectId: v.id("projects")` on both tables.

Indexes (0.3a):

- `notes.by_projectId_and_updatedAt` — `["projectId", "updatedAt"]` (project home recent notes)
- `chats.by_projectId_and_updatedAt` — `["projectId", "updatedAt"]` (project home recent chats)

Keep existing user-scoped list indexes; filter loose items in queries with `projectId === undefined` or absent.

### Referential integrity

- On project **delete**: define in implementation (recommend: block delete if notes/chats still reference, or clear `projectId` — pick at plan time; default **clear assignment** + archive-only for v1, no hard delete in 0.3).
- On assign: verify `project` owned by same user and not archived (or allow assign to archived — default **reject assign to archived**).

## Convex API (0.3a)

- `projects.create` / `list` (active) / `listArchived` / `get` / `update` (name, instructions, archived) / `archive` mutation
- `notes.update` — optional `projectId` patch (null = loose)
- `chats.update` — optional `projectId` patch; when patching note’s `projectId`, internal helper syncs dependent chats
- `notes.listByProject` / `chats.listByProject` — paginated or capped at 8 for home (can use existing list + filter if cheaper initially)

**Sync rule (notes → chats):** In `notes.update`, when `projectId` changes, patch all `chats` with `noteId === this note` and same `userId` to the new `projectId` (or clear).

See ADR: [docs/adr/0002-note-project-id-syncs-chats.md](../../adr/0002-note-project-id-syncs-chats.md).

## UI (0.3a)

- Sidebar: projects list, New project, Archived section
- Note properties: **Project** select (None + projects; archived hidden)
- Chat chrome: change project (header/menu)
- Remove dependence on `FIXTURE_PROJECTS` for navigation (fixtures may remain for unmigrated demos until shell fully wired)

## UI (0.3b)

- **Project home** component: strip (name edit, instructions), recent lists, New note, New chat, Add existing note (loose only)
- **Project tab** type in shell tab model (id = project id)
- New note from home → `create` with `projectId`
- New chat from home → `create` with `projectId` only

## Agent (0.3b)

When `chat.projectId` is set, Hono/agent path loads project (name + instructions) and prepends a fixed system or developer snippet. Does not replace full context system. No chip in UI.

## Out of scope (0.3)

- Context chip dropdown
- Artifacts, `@` mentions, citations in chat UI
- Agent tools: `list_projects`, `move_chat`, `create_project_from_chat`, `log_decision`
- Pins on project home, global Favorites sidebar
- Library filter by project (nice follow-up)
- Embeddings / `search_workspace` (0.4)
- Decisions log

## Done when

**0.3a**

- Create, rename, archive, restore projects
- Assign note/chat via UI; loose notes stay loose
- Sidebar shows real projects

**0.3b**

- Open project tab → project home with instructions strip and recent lists
- New note/chat from home scoped correctly
- Add loose note from home
- Project chat run receives name + instructions in prompt path
- Bill-splitter story: project → dump notes → project chat about work (manual context, no chip)

## Glossary

Recorded in [CONTEXT.md](../../../CONTEXT.md) under **Projects**.