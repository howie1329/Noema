# Noema

Noema brings Markdown notes, AI conversations and folders into one workspace. The goal is to help people research a question, plan together and keep the result as a document they can take anywhere.

See the [roadmap](docs/ROADMAP.md) for completed work and next priorities, and the [product brief](docs/PRODUCT_BRIEF.md) for intended behavior.

## What’s in the product (today)

| Area | Behavior |
| --- | --- |
| Notes | Convex-backed editor (Tiptap), properties (type / status / tags / **project**) |
| Editor | Markdown saved in `notes.body`. Slash menu, and a block gutter on top-level blocks |
| Edits | A requested change from note-scoped chat or an `@noema` line is written into the note. History keeps the before and after snapshot |
| Chats | Streaming replies, attachments, note context and folder instructions |
| Projects | Folders with instructions, paginated contents and archiving |
| Sidebar | Synced Pinned and Recent shortcuts, drag and drop and manual filing |
| Search | Keyword matches across the workspace plus semantic note results when configured |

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

For semantic search, configure `OPENROUTER_API_KEY` on the Convex deployment. Review [note processing and backfill](docs/adr/0003-note-embeddings.md) and [search behavior](docs/adr/0004-hybrid-search.md) before enabling external processing. Keyword search works independently.

## UI components

Add shadcn components from the web app context (they land in `packages/ui`):

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

```tsx
import { Button } from "@workspace/ui/components/button";
```

## Docs

- [Roadmap and progress](docs/ROADMAP.md)
- [Product overview](PRODUCT.md)
- [Web app](apps/web/README.md) and [agent server](apps/server/README.md)
- Product brief: [`docs/PRODUCT_BRIEF.md`](docs/PRODUCT_BRIEF.md)
- Domain / glossary: [`CONTEXT.md`](CONTEXT.md)
- Agent guidance: [`AGENTS.md`](AGENTS.md)
