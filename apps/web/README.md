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

The shell is live data, not mock fixtures:

- **Sidebar** — Home (projects + recent notes/chats), Chats, Library
- **Tabs** — notes, chats, or **project home**; all tabs can be closed (empty main state)
- **Projects** — create / archive / unarchive; assign from note properties or chat header; project home for instructions and scoped create/attach
- **Ask Noema** — right rail chat, optionally note-scoped (inherits note `projectId` when creating)

Focus helpers: `src/lib/shell-focus.ts`. Project list hook: `src/hooks/use-workspace-projects.ts`.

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
