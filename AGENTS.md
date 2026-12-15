<!-- agentkit:start agents -->
# Noema

TanStack Start monorepo with shared shadcn/ui (`@workspace/ui`). Product docs live under `docs/`.

## Project map

| Path | Role |
| --- | --- |
| `apps/web` | TanStack Start (Vite) React app — file routes in `src/routes/` |
| `apps/server` | Hono agent server — `/health`, `/chat`, `/note-ask`, `/note-title` |
| `convex/` | Schema, queries, and mutations |
| `packages/ui` | Shared UI: components, hooks, lib, `globals.css` |
| `docs/` | Product brief, ADRs, specs, and plans. Living product docs are `docs/PRODUCT_BRIEF.md`, `PRODUCT.md`, and `CONTEXT.md` |
| `docs/pictures` | Design / reference images |
| `agentkit.config.json` | AgentKit skill config |

UI components are added via shadcn into `packages/ui` and imported as `@workspace/ui/components/...`.

## Commands

Root (pnpm + Turborepo):

| Task | Command |
| --- | --- |
| Dev | `pnpm dev` |
| Build | `pnpm build` |
| Lint | `pnpm lint` |
| Format | `pnpm format` |
| Typecheck | `pnpm typecheck` |

`apps/web` also has `pnpm generate-routes` (TanStack Router) and `pnpm preview`. Prefer root turbo scripts unless you need a package-local script.

Package manager: **pnpm** (`pnpm@11.25.0`). Node `>=22.12.0`.

## Workflow expectations

- Keep app code in `apps/web`; keep reusable UI in `packages/ui`.
- Add shadcn components from the web app context: `pnpm dlx shadcn@latest add <name> -c apps/web`.
- Prefer file-based routes under `apps/web/src/routes/`; regenerate the route tree when needed.
- Do not invent npm scripts — only use scripts defined in package manifests.
- Issue tracking uses local markdown under `.scratch/<feature>/` — see `docs/agents/issue-tracker.md`.

## Companion docs

This install uses `templateSet: minimal` — `AGENTS.md` is the sole core guidance file. Adapters for Cursor and Claude point here.

The current UI design system lives in [DESIGN.md](DESIGN.md).

## Safety

- Do not commit secrets, `.env*` values, or credentials.
- Do not modify lockfiles or CI unless the task explicitly requires it.
- Treat generated files such as `apps/web/src/routeTree.gen.ts` as generated output.

## Before finishing

1. Run relevant checks: `pnpm lint` and/or `pnpm typecheck` for touched packages.
2. Confirm UI imports resolve from `@workspace/ui`.
3. Summarize what changed and how to verify it.
<!-- agentkit:end agents -->

## UI changes

- Read the foundations and relevant surface sections in [DESIGN.md](DESIGN.md) before changing UI. Treat older plans and screenshots as historical context.
- Check the existing component and its scoped styles. Reuse shared tokens and `@workspace/ui` primitives. Keep marketing and workspace styles separate.
- Preserve keyboard access, visible focus, reduced motion, user preferences and unsaved work. Check both themes and narrow layouts.
- Verify affected views in the rendered app, including relevant loading, empty and error states. Report any unverified states or use of sample data.
- Update `DESIGN.md` in the same change when design rules, defaults, shortcuts or responsive behavior change. Update affected regression tests.

## UI SDK

Sidebar trees and other ui-sdk work: follow `.agents/skills/ui-sdk/SKILL.md` if it is installed, and read `apps/web/node_modules/@ui-sdk/react/docs/llms.txt`. To build a new component, search `apps/web/node_modules/@ui-sdk/react/docs/core.md` by heading, and read `rendering.md` next to it.

## Agent skills

### Issue tracker

Local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout (`CONTEXT.md` + `docs/adr/`). See `docs/agents/domain.md`.

<!-- convex-ai-start -->

This project uses [Convex](https://convex.dev) as its backend.

When working on Convex code, **always read
`convex/_generated/ai/guidelines.md` first** for important guidelines on
how to correctly use Convex APIs and patterns. The file contains rules that
override what you may have learned about Convex from training data.

Convex agent skills for common tasks can be installed by running
`npx convex ai-files install`.

<!-- convex-ai-end -->
