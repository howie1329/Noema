# Noema

One workspace for notes and chat: a file tree the agent keeps organized, then capture and reminders, then a handoff as Markdown, a PDF, or a file in a repo. Direction: [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md).

The running app is behind that direction. Monorepo with TanStack Start, Convex, shared shadcn/ui, and a Hono agent server.

## What’s in the product (today)

| Area | Behavior |
| --- | --- |
| Notes | Convex-backed editor (Tiptap), properties (type / status / tags / **project**) |
| Editor | Markdown saved in `notes.body`. Slash menu, and a block gutter on top-level blocks |
| Edits | A requested change from note-scoped chat or an `@noema` line is written into the note. History keeps the before and after snapshot |
| Chats | Streaming via the agent server; optional note scope and/or **project** assignment |
| Projects | Named containers with instructions; sidebar list + archived; **project home** tab |
| Agent | Injects note body and/or project name + instructions into the model call |

Domain glossary: [`CONTEXT.md`](CONTEXT.md). Direction: [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md).

## Structure

| Path | Role |
| --- | --- |
| `apps/web` | TanStack Start (Vite) app — port 3000 |
| `apps/server` | Hono agent server (Node) — port 3001 |
| `convex/` | Schema + queries/mutations (notes, chats, projects, messages) |
| `packages/ui` | Shared UI components (`@workspace/ui`) |
| `docs/` | Product brief, ADRs, specs, plans |

## Requirements

- Node `>=22.12.0`
- pnpm `11.25.0` (via `packageManager` field)
- Clerk + Convex configured for the signed-in shell (see `apps/web` / Convex dashboard)

## Setup

```bash
pnpm install
```

## Development

```bash
pnpm dev                 # turbo: web + server
pnpm --filter web dev    # web only → http://localhost:3000
pnpm --filter server dev # server only → http://localhost:3001
```

Run Convex locally or against a deployment as you already do for this repo (`npx convex dev` / dashboard). Other root scripts: `pnpm build`, `pnpm lint`, `pnpm format`, `pnpm typecheck`.

## UI components

Add shadcn components from the web app context (they land in `packages/ui`):

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

```tsx
import { Button } from "@workspace/ui/components/button";
```

## Docs

- Product brief: [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md)
- Domain / glossary: [`CONTEXT.md`](CONTEXT.md)
- Agent guidance: [`AGENTS.md`](AGENTS.md)
