# Agent server

Hono app on Node. Owns AI / model and external API calls (per product brief).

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
