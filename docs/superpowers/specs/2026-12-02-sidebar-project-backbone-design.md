# Sidebar as the project backbone — design

> Status: superseded on Dec 12, 2026. The sidebar direction is a file tree of notes, chats, and folders, plus a vault link, an inbox popover, and an entry for agents. See `docs/PRODUCT_BRIEF.md`. This file records Direction A, which the running app still uses.

Date: 2026-12-02  
Status: Approved (Direction A)  
Source: sidebar backbone conversation; UI SDK as the interaction kernel

Companion mockups:

- [Direction A — contents in place](../../pictures/sidebar-direction-a-contents.jpg)
- [Direction B — inside a project](../../pictures/sidebar-direction-b-inside.jpg)
- [Shared — drag to reassign](../../pictures/sidebar-dnd-reassign.jpg)

Interactive comparison: [Sidebar as project backbone](https://cursor.com/canvas/store-431d8cfc-bc3b-4bed-a29e-5c1c91c9a59a/4aad8657-e8dd-409c-9c26-d6a331ce5b09).

## Goal

Make the **sidebar** the map of a project, not only a list of project names that dump you into **project home**.

Today you can *name* a project from Home. You cannot *live* in one from Home. Notes and chats for that effort live in the main pane (project home) or in unfiltered Chats / Library lists. Reorganization is a select in note properties or a picker on project home.

This slice treats the left card as the backbone: orientation, membership, and reorganization happen there, with pointer and keyboard, using [UI SDK](https://ui-sdk.dev) for the interaction kernel (tree, reorder, transfer). Main stays the reading/writing surface. Ask Noema stays the rail.

Two directions are specified in full. They share chrome, data, and drag rules. They differ in whether the sidebar **shows a project’s contents in place** or **puts you inside a project**.

## Current gap

Home nests notes under projects, and a note can be dragged to another project. Chats and Library stay global lists. Favorites are still absent. Search, New tab, Trash, Settings, and Notifications render and do nothing. Opening a project focuses a project tab whose main pane is project home.

That nested tree is the Direction A ship. It is not the full approved v2 shell in `docs/PRODUCT_BRIEF.md` and `docs/pictures/layout_draft.png`, which also showed Favorites above and Recents below.

0.3 also locked “open project → project tab, not sidebar-only.” This design **keeps project home in main**. The sidebar becomes the map *to* that home and to the notes inside it. It does not replace project home.

## Shared chrome (both directions)

Do not redesign the floating-card shell. Keep:

| Piece | Stays |
| --- | --- |
| Zinc canvas, 8px gaps, 12px radius cards | Yes |
| Sidebar width ~256px, collapse `⌘\` | Yes |
| Workspace name, New menu, collapse | Yes |
| Home / Chats / Library tabs | Yes |
| Search, Ask Noema (violet sparkle only), New tab | Yes — Search still `⌘K`; New tab still later |
| Footer Trash / appearance / settings | Yes |
| Main tabs + pane stack rules | Unchanged |
| Chat rail follows focused pane | Unchanged |
| Project home in main | Unchanged: instructions strip, recent lists, New note / New chat / Add existing |

**Favorites** stay deferred until the tree exists. Pinning is how you promote a note above recents; it is not how you learn project structure.

**Library** and **Chats** stay exhaustive indexes in this slice. A project filter on those tabs is a follow-up, except in Direction B where the whole sidebar is already scoped.

## Shared interaction rules

These rules are the same in A and B. They are the reason to bring in UI SDK instead of hand-rolling `pointerdown`.

### What can nest

One level only: **project → notes**.

- A project row is a branch.
- A note row is a leaf.
- Notes do **not** nest under notes. Folders and wiki-parenting are later (`docs/PRODUCT_BRIEF.md`: projects, then folders).
- Chats do **not** nest under a project on Home. A note-scoped chat already opens as note in main + chat in the rail (`docs/superpowers/specs/2026-12-01-note-scoped-chat-open-design.md`). Nesting both notes and chats under the same Home row fights that spatial rule.

Project chats (no `noteId`) live on project home and in the Chats tab. Direction B may list them in the scoped Chats group because that sidebar *is* the project.

### Click vs chevron

| Target | Click | Chevron / arrow |
| --- | --- | --- |
| Project label | Open **project home** in main (existing project tab) | Expand / collapse children without changing main |
| Note row | Open that note (replace top pane; `⌥` / `⌘` keep current shell rules) | n/a |
| Chat row (Chats tab, or B’s scoped chats) | Existing note-scoped vs workspace-chat open rules | n/a |

Pressing a project row must not steal expand/collapse. UI SDK Tree already separates `expandOnPress` from activation; set `expandOnPress` to `false` so the label opens home and the indicator toggles the branch.

### Create inheritance

New note and New chat inherit the **focused project**:

- Direction A: the selected or expanded project if exactly one is in focus; otherwise loose.
- Direction B: the project you are inside; otherwise loose.

The header New menu stays. The per-section `+` on Projects stays (inline name draft, already shipped).

### Drag and drop (the backbone move)

Membership is still `projectId` on the note or chat (at most one; unset = **loose**). Drag is how you change it without opening properties.

| Gesture | Result |
| --- | --- |
| Drop a note onto a project row (or into its open child list) | Set `projectId`; ADR-0002 still syncs note-scoped chats |
| Drop a note onto a **Loose** drop zone, or outdent to depth 0 | Clear `projectId` |
| Reorder a note among siblings under the same project | Persist `sidebarOrder` (see Data) |
| Drop a chat (from Chats, or from B’s chat group) onto a project | Set chat `projectId`; do not invent a `noteId` |
| Drop onto an **archived** project | Refuse; announce why |
| Nest a note under a note | Refuse (`maxDepth` 1) |
| Drag a project onto a project | Refuse in this slice (no project nesting) |

Pointer and keyboard share one draft: pickup → move → drop or Escape. Failed Convex writes roll the tree back.

Row menu (always visible on touch): Move to…, Open, Rename project, Archive. Touch does not rely on drag.

### Recents

Workspace Recents stay a jump list of the last 8 notes / chats by `updatedAt`. They are not a second tree. Dragging from Recents onto a project is the same assign as dragging from Library.

## Direction A — Contents in place

The sidebar stays a **workspace map**. You never leave Home. Expanding a project reveals its notes under it.

```
Noema
  Home | Chats | Library
  Search · Ask Noema · New tab
  Favorites          (later)
  Projects
    ▾ Noema                    24
        Auto-linking design
        Edges schema           ← selected
        Command bar routing
    ▸ Slate 1.2                11
    ▸ WGU D315                 17
    ▸ Job search                8
    Archived ▸
  Recent notes
  Recent chats
```

![Direction A — nested notes under the expanded Noema project, workspace Recents still visible](../../pictures/sidebar-direction-a-contents.jpg)

### Behavior

- Home lists every active project. Archived stays a collapsed section at the bottom of Projects, not in the main list.
- Expand loads / shows notes with that `projectId`. Cap visible children at **24**, then a “Show all in Library” row (Library filter is a follow-up; until then this row opens project home).
- Count badge is **note count** in the project, not notes+chats.
- Children sort by `sidebarOrder` if set, else `updatedAt` desc.
- Chats tab and Library tab stay global flat lists. You can drag a Library row onto a project branch (transfer across lists).
- Empty project: expanded branch shows “No notes yet” plus the existing `+` affordance, not a fake child.

### Why this direction

- Matches `layout_draft.png` and the original fixture tree.
- You can see two projects at once. Bill-splitter and Noema can both be open in the tree.
- No new shell mode. Home / Chats / Library keep their current meaning.
- Project home stays useful: instructions, attach loose notes, project chat, counts that are not in the tree.

### Cost

- Deep trees get noisy. Cap + “show all” is mandatory.
- People who want “I am only in this effort” still see other projects. That is the point of a map; it is also the objection.

## Direction B — Inside a project

Selecting a project **enters** it. The sidebar header becomes that project. Home / Chats / Library list only that project’s items until you go back to the workspace.

```
← Workspace
Noema                              24
Project instructions on
  Home | Chats | Library     (caption: In Noema)
  Search · Ask Noema
  New note · New chat
  Notes
    Auto-linking design
    Edges schema                   ← selected
    Command bar routing
    Memory pipeline
    Review queue
  Chats
    What’s still unresolved
    Bill splitter context
```

![Direction B — back to Workspace, project name as header, notes and chats scoped to Noema](../../pictures/sidebar-direction-b-inside.jpg)

### Behavior

- From workspace Home, clicking a project row **enters** it (and still opens project home in main). Chevron-only expand is not the primary model; the project *is* the sidebar.
- Back control: `← Workspace` (Escape when the tree is not in a drag draft).
- Project switcher on the name (menu of active projects) so you can jump without popping to the workspace map.
- Home in this mode is the project’s notes (and optional pinned later). Chats is this project’s chats. Library is this project’s notes with more room / sort — not a second global library.
- Workspace Recents are hidden while inside. That is intentional: you asked to be in the effort.
- Create always inherits this `projectId`.
- Empty project: scoped empty states with New note / New chat, same copy as project home empty, not a dead list.

### Why this direction

- Strongest “I am in this effort” feeling. Matches “a project is the home for one effort.”
- Chats and Library become useful *inside* the project without a filter control.
- Less noisy: you never see Slate 1.2 while writing Edges schema.

### Cost

- Invents a shell mode. Home / Chats / Library mean something different inside vs outside.
- Hides the workspace map. Getting to another project is Back or the switcher.
- Fights the current three-tab information architecture unless we are willing to retitle or caption them (“In Noema”).
- Two empty states (workspace and inside) to design and test.

## Drag, visually

Same kernel in both directions. Direction A uses **tree reorder** (indent = assign). Direction B uses **list reorder** inside the project plus **transfer** when dragging to the Workspace back row or the project switcher.

![Mid-drag: a note ghost with a +1 badge, original slot dimmed, drop target on a project row](../../pictures/sidebar-dnd-reassign.jpg)

Drop feedback:

- **Gap line + hollow dot** at the indent where the note will sit (UI SDK tree preview).
- **Ring** on a collapsed project when the pointer is in the “drop inside” zone; hold ~400ms to auto-expand.
- **Amber line + reason** when `canDrop` refuses (archived, max depth, project-on-project).
- Keyboard: Space pickup, Up/Down place, Left/Right change depth (A only), Space drop, Escape cancel. Instructions live in `aria-describedby` on the tree.

## UI SDK as the interaction kernel

Human interaction is the product here: nested trees, reparenting, transfer across Home / Library / Chats, keyboard parity, touch fallback, and (later) the assistant doing the same moves.

[UI SDK](https://ui-sdk.dev) is a library of **behaviors** (focus, selection, popups, drag and drop, trees) plus unstyled React parts. Agents compose those behaviors into components and, separately, can **call component actions** through an agent bridge. It is not a visual theme and it does not replace shadcn.

### Why this, not a one-off `dnd-kit` tree

| Need | UI SDK | Hand-rolled dnd-kit / Pragmatic | shadcn-registry trees (Hairline, beui AI sidebar) |
| --- | --- | --- | --- |
| Pointer + keyboard share one draft | `createTreeReorder` / `createTransfer` | You wire both | Usually yes |
| Max depth, disabled rows, refuse-with-reason | First-class | You write it | Varies |
| Move between lists (Library → project) | `createTransfer` | Second system | Often one tree only |
| Roving tabindex + `role="tree"` | `Tree` + `createRovingFocus` | Easy to get wrong | Usually yes |
| Unstyled, match existing sidebar card | Yes | Yes | Comes with someone else’s chrome |
| Agent can rename / move without clicking | `createAgent()` snapshot + `act` | Browser-tools only | No |
| Fits “agent builds the component” workflow | Official skill: `npx skills@latest add vercel-labs/ui --skill ui-sdk` | No | shadcn add |

Noema is an AI workspace. The same sidebar an owner drags should later be a thing the assistant can operate: “Move Edges schema to Slate 1.2” should hit `onMove`, not a DOM click script. UI SDK’s benchmark against Base UI + browser tools is the reason to pay the extra kernel, not a generic preference for new libraries.

### What we adopt

Install `@ui-sdk/react` and `@ui-sdk/core` (React 19, already true). Add the ui-sdk skill. Document in `AGENTS.md`: before using ui-sdk, follow that skill and read `node_modules/@ui-sdk/react/docs/llms.txt`.

Use:

1. **`Tree` / `TreeItem` / `TreeGroup` / `TreeItemLabel` / `TreeItemIndicator`** from `@ui-sdk/react/tree` for Home’s project tree (A) and for scoped lists that still need expand (B is mostly a flat tree of notes).
2. **`createTreeReorder`** for A: rows as `{ key, depth }`, `maxDepth: () => 1`, `indent` 16–20px to match current `text-xs` sidebar rows, `preview: true`.
3. **`createTransfer`** for dragging between Library / Recents / Chats and the Projects tree, and for B’s “drop on Workspace” to leave the project.
4. **`createPreference`** for expanded project ids and “inside project” (B) so collapse/enter survive reload.
5. **`createAgent` later** — not in the first implementation slice. Wire when chat tools include `move_chat` / a future `move_note`. Snapshot labels must be the visible row names.

### What we do not adopt

- Do **not** replace shadcn `Sidebar`, `Tabs`, `Button`, `DropdownMenu`, `Sheet`. Those already sit on Base UI inside the floating card. UI SDK goes **inside** `SidebarContent` for the lists that reorder.
- Do **not** swap the whole app to UI SDK primitives. Two headless libraries is acceptable if the boundary is sharp: Base UI = chrome; UI SDK = tree + drag + transfer.
- Do **not** install a third-party “AI sidebar” block (`@beui/ai-sidebar`, Intelligo). Those own layout, menus, and resource types we already have. Steal ideas (optimistic move, marquee labels, touch row menu); do not steal the shell.
- Do **not** allow `createTreeReorder` to indent notes under notes. `maxDepth: 1` is a product rule, not a default.

### Composition sketch

```
AppSidebar (shadcn Sidebar in floating card)
  SidebarHeader          existing tabs + Search + Ask Noema
  SidebarContent
    ProjectsTree         UI SDK Tree + createTreeReorder   (A)
      or ScopedProject   UI SDK list/tree + createTransfer (B)
    Recents              UI SDK list + createTransfer source
  SidebarFooter          existing
```

A move commits through existing Convex `notes.update` / `chats.update` (`projectId`, later `sidebarOrder`). UI SDK keeps a draft; `onRowsChange` / `onMove` maps to `{ key, parent, index }` as documented on `createTreeReorder` (`parent` is the project id, or `null` for loose). Rejecting the promise rolls back.

Row height and type stay ours: `SidebarMenuButton` size `sm`, `FileText` / `FolderKanban` / `MessageSquare`, `text-xs`. UI SDK `render` / parts let us keep that markup.

## Data model

No new tables.

**Already shipped**

- `projects` with `archived`
- `notes.projectId` / `chats.projectId`
- ADR-0002: note `projectId` change patches note-scoped chats

**Add in this slice**

```ts
// notes and chats
sidebarOrder: v.optional(v.number()),
```

Index: `["projectId", "sidebarOrder"]` (and a loose equivalent is not required; loose Recents stay `updatedAt`).

Rules:

- Unset `sidebarOrder` sorts after ordered rows, then by `updatedAt` desc.
- Reorder writes dense or fractional order only for the affected siblings, not the whole workspace.
- Assign to a project without an explicit index appends (end of that project’s list).
- Do not invent folders, parent-note ids, or multi-project membership.

**Client-only (UI SDK preference)**

- Expanded project ids
- Direction B: `enteredProjectId` (null = workspace)

**Queries**

Home tree cannot keep using a single `notes.list` plus client group-by once counts grow. Add `notes.listByProject` (already used on project home, limit 8) with a higher cap for the tree, plus `notes.countByProject` or include counts on `projects.list`. Do not subscribe every note in the workspace just to indent three children.

## Project home vs sidebar

Do not collapse project home into the sidebar.

| Job | Sidebar | Project home |
| --- | --- | --- |
| Where is this note | Tree / scoped list | — |
| Reassign / reorder | Drag, keyboard, row menu | Add existing note (keep) |
| Instructions | B may show an “Instructions on” chip | Editor for name + instructions |
| New work | Inherit project | Explicit New note / New chat |
| Project chat (no note) | Chats tab (B: scoped) | New chat action |
| Archive / restore | Row menu | Existing control |

If a list appears in both places (recent notes), they are the same documents, not two sources of truth. Sidebar is complete-enough for the cap; home is the same query with the current limit of 8 until we raise it.

## Hybrid (do not ship as a third mode)

A is the map. B is a **filter mode on top of A**: “Open in sidebar” from the project row menu enters B. Same tree kernel, same `projectId` writes.

Ship A first. Add B only if daily use shows the map is too noisy. Building B first makes A harder (you have to reintroduce other projects). Building A first makes B a scoped view of the same tree.

## Recommendation

**Ship Direction A**, with UI SDK as the tree + drag kernel, without entering a project.

Reasons:

1. It is already drawn in the approved layout.
2. It does not retitle Home / Chats / Library.
3. It keeps workspace Recents, which is how you actually return to work.
4. Drag-to-assign is the backbone move; A makes the destination visible (the other project is on screen).
5. B remains a later mode, not a rewrite.

If you want the “inside” feeling without B, do this inside A: when a project is expanded and a note in it is focused, dim other projects (opacity only, still droppable). That is chrome, not a new mode.

## Out of scope

- Folders inside a project
- Global Favorites (next sidebar slice after the tree)
- Search / command bar (`⌘K`) implementation
- Context chip, embeddings, `search_workspace`
- Graph view, review queue inbox row (badge on Bell can stay fake until the queue exists)
- Replacing Base UI / shadcn chrome
- Agent bridge `createAgent` in the first PR (design for labels now; wire after project tools)
- Mobile drawer redesign beyond “row menu instead of drag”
- Note-under-note nesting, project-under-project

## Implementation slices (after approval)

1. **Tree without drag** — expandable project rows, children from `listByProject`, click rules, counts, cap + “show all.”
2. **UI SDK kernel** — install, skill, `Tree` composition inside `SidebarContent`, `createTreeReorder` with `maxDepth` 1, Convex `projectId` + `sidebarOrder`, rollback.
3. **Transfer** — Library / Recents / Chats as sources; Loose drop zone; refuse archived; row menu Move to… for touch.
4. **Polish** — keyboard announcements, auto-expand on hold, create inheritance, tests for assign + order + ADR-0002.
5. **Optional B** — entered-project preference, back control, scoped tabs, project switcher. Only if A is not enough.
6. **Later** — Favorites; agent bridge on the same actions.

## Open questions

These are the only decisions still needed before an implementation plan:

1. **A or B as the first ship?** Recommendation: A. B specified so the kernel does not paint us into a corner.
2. **Manual order vs recency under a project?** Recommendation: persist `sidebarOrder` once drag exists; until the first reorder, show `updatedAt`.
3. **Count badge?** Recommendation: notes only.
4. **Child cap?** Recommendation: 24, then show-all → project home.
5. **Dim other projects when one is focused?** Recommendation: yes, as A’s “inside” hint, not a mode.

## Glossary

Uses existing terms in `CONTEXT.md`: **Project**, **Loose note**, **Loose chat**, **Project home**, **Project tab**, **Project chat**, **Note-scoped project chat**, **Archived project**, **Sidebar Home**, **Sidebar Chats**, **Sidebar Library**.

No new product nouns. “Entered project” is Direction B chrome, not a stored type.
