# Agent server

Hono app on Node. Handles model calls for chat, note edits and titles using the signed-in user’s Convex access. Convex handles [background note embeddings](../../docs/adr/0003-note-embeddings.md) and [semantic search](../../docs/adr/0004-hybrid-search.md) separately.

## Run

From the monorepo root:

```bash
pnpm --filter server dev
```

Listens on **http://localhost:3001**.

| Route | Purpose |
| --- | --- |
| `GET /health` | Liveness |
| `POST /chat` | Streaming chat run (Clerk Bearer + Convex persistence) |
| `POST /note-ask` | Run an in-note ask for a pending proposal and write the note through `edit_note` |
| `POST /note-title` | Generate a short note title from body (JSON `{ title }`; does not persist) |

## Chat context

Note chat and inline `@Noema` share a request-local snapshot. The server budgets recent conversation turns, instructions, tool results and output before including the full Markdown or an outline and relevant passages. Project instructions apply without loading the folder contents.

- `search_workspace` searches the active project or the full account for standalone chats and unfiled notes. It allows three searches per turn and returns up to eight hits each. Use `read_chat`, `list_folder` and `read_note` with turn-local source keys. After deploying project filters to an existing environment, run `npx convex run embeddings:syncScope '{"notes":true}'` once to populate index metadata. Moves schedule their own updates.
- `read_note` accepts a source key, a search query or a zero-based starting passage. Inline requests can only read their source note.
- `summarize_note` processes all sections in order and reduces the results to fit. Partial failures stop the summary.
- `edit_note` queues exact Markdown replacements against the source revision. Convex checks the revision again when applying and records snapshots for undo.

Run the server regressions from this directory with `node --import tsx --test tests/long-note.test.ts`.

## Env

Put vars in `apps/server/.env.local` (loaded automatically by `pnpm dev` / `pnpm start`).

| Variable | Required | Purpose |
| --- | --- | --- |
| `CONVEX_URL` | for `/chat` | Convex deployment URL |
| `CLERK_SECRET_KEY` | for `/chat` | Verify Clerk JWTs |
| `AI_GATEWAY_API_KEY` | for model calls | Vercel AI Gateway |
| `CORS_ORIGIN` | no | Default `http://localhost:3000` |
| `PORT` | no | Default `3001` |

Clients should send the **Convex** Clerk JWT (`getToken({ template: "convex" })`) as `Authorization: Bearer …`.

## Scripts

| Script | What it does |
| --- | --- |
| `dev` | `tsx watch src/index.ts` |
| `build` | `tsc` → `dist/` |
| `start` | `node dist/index.js` |

## Stack

- Hono + `@hono/node-server`
- Vercel AI SDK (`ai`, `@ai-sdk/gateway`)
- `@clerk/backend` token verify
- `convex` HTTP client (as the user)
