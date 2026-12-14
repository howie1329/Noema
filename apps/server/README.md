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
| `POST /note-ask` | Run an in-note ask for a pending proposal and write the note through `editNote` |
| `POST /note-title` | Generate a short note title from body (JSON `{ title }`; does not persist) |

## Chat context

For `POST /chat`, after loading the chat document the server may set model `instructions`:

1. **Note** — if `chat.noteId` is set, load the note and prepend title + truncated body.
2. **Project** — if `chat.projectId` is set, load the project and append name + optional project instructions.

Both can apply (note block first, then project). See `src/chat.ts` and `src/convex.ts` (`loadNote`, `loadProject`).

The server includes up to 8,000 characters of note body in context. The `read_note` tool has the same limit. Folder instructions supply guidance without loading every item in the folder. Inline asks currently request an edit.

See the [roadmap](../../docs/ROADMAP.md) for long-document support, workspace retrieval, planning and web research.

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
