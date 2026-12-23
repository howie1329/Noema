import { defineApp } from "convex/server"
import { v } from "convex/values"

const app = defineApp({
  env: {
    MEMORY_LEARNING: v.optional(v.string()),
    OPENROUTER_API_KEY: v.optional(v.string()),
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
  },
})

export default app
