import { serve } from "@hono/node-server"
import { Hono } from "hono"
import { cors } from "hono/cors"

import { AuthError, requireBearerUserId } from "./auth.js"
import { handleChatPost } from "./chat.js"
import { handleNoteAskPost } from "./note-ask.js"
import { handleNoteTitlePost } from "./note-title.js"
import { getServerEnv, requireChatEnv } from "./env.js"

const env = getServerEnv()
const app = new Hono()

app.use(
  "*",
  cors({
    origin: env.corsOrigin,
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "OPTIONS"],
  }),
)

app.get("/", (c) => c.text("Noema agent server"))

app.get("/health", (c) => c.json({ status: "ok" }))

app.post("/note-title", async (c) => {
  try {
    const chatEnv = requireChatEnv(env)
    const { token } = await requireBearerUserId(
      c.req.header("Authorization"),
      chatEnv.clerkSecretKey,
    )
    const body: unknown = await c.req.json()
    return await handleNoteTitlePost({
      body,
      token,
      convexUrl: chatEnv.convexUrl,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return c.json({ error: error.message }, { status: 401 })
    }
    if (error instanceof Error && error.message.includes("requires CONVEX_URL")) {
      return c.json({ error: error.message }, 503)
    }
    console.error(error)
    return c.json({ error: "Internal server error" }, 500)
  }
})

app.post("/note-ask", async (c) => {
  try {
    const chatEnv = requireChatEnv(env)
    const { token } = await requireBearerUserId(
      c.req.header("Authorization"),
      chatEnv.clerkSecretKey,
    )
    const body: unknown = await c.req.json()
    return await handleNoteAskPost({
      signal: c.req.raw.signal,
      body,
      token,
      convexUrl: chatEnv.convexUrl,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return c.json({ error: error.message }, 401)
    }
    if (error instanceof Error && error.message.includes("requires CONVEX_URL")) {
      return c.json({ error: error.message }, 503)
    }
    console.error(error)
    return c.json({ error: "Internal server error" }, 500)
  }
})

app.post("/chat", async (c) => {
  try {
    const chatEnv = requireChatEnv(env)
    const { token } = await requireBearerUserId(
      c.req.header("Authorization"),
      chatEnv.clerkSecretKey,
    )
    const body: unknown = await c.req.json()
    return await handleChatPost({
      signal: c.req.raw.signal,
      body,
      token,
      convexUrl: chatEnv.convexUrl,
    })
  } catch (error) {
    if (error instanceof AuthError) {
      return c.json({ error: error.message }, 401)
    }
    if (error instanceof Error && error.message.includes("requires CONVEX_URL")) {
      return c.json({ error: error.message }, 503)
    }
    console.error(error)
    return c.json({ error: "Internal server error" }, 500)
  }
})

serve(
  {
    fetch: app.fetch,
    port: env.port,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`)
  },
)
