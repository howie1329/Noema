# Web app

TanStack Start (Vite) React frontend. Marketing at `/`; signed-in **workspace shell** at `/home` (Convex notes, chats, and projects). Shared UI comes from `@workspace/ui`.

## Run

From the monorepo root:

```bash
pnpm --filter web dev
```

Or from this package:

```bash
pnpm dev
```

App: **http://localhost:3000**. Requires Clerk auth and a Convex deployment URL (same setup as the rest of the monorepo).

## Workspace shell

- **Sidebar** — synced Pinned and Recent shortcuts above a draggable Workspace tree. Inbox, Vault and Agents are disabled previews.
- **Folders** — browse paginated notes and chats, set chat instructions and archive or restore folders.
- **Notes** — edit Markdown, manage properties and request edits through inline `@Noema` or note chat. AI edit history includes before and after snapshots.
- **Chat** — stream responses in standalone or note-scoped conversations and attach files. A note-scoped chat follows the note’s folder.
- **Search** — show keyword results first and merge semantic note matches when available.

See the [roadmap](../../docs/ROADMAP.md) for progress on universal mentions, Plan and Research modes, interactive controls and Vault.

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | Vite dev server (port 3000) |
| `build` | Production build |
| `preview` | Preview production build |
| `generate-routes` | Regenerate TanStack Router tree |
| `lint` | ESLint |
| `typecheck` | `tsc --noEmit` |
| `format` | Prettier on `ts` / `tsx` |

## Routes

File routes live in `src/routes/`. After adding or renaming routes, run `pnpm generate-routes` (or rely on the Vite plugin during `dev`).

## UI components

Add shadcn components from this app context (they install into `packages/ui`):

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

```tsx
import { Button } from "@workspace/ui/components/button";
```
