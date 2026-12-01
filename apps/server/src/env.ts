export type ServerEnv = {
  port: number
  convexUrl: string | undefined
  clerkSecretKey: string | undefined
  aiGatewayApiKey: string | undefined
  corsOrigin: string
}

export function getServerEnv(): ServerEnv {
  return {
    port: Number(process.env.PORT ?? 3001),
    convexUrl: process.env.CONVEX_URL,
    clerkSecretKey: process.env.CLERK_SECRET_KEY,
    aiGatewayApiKey: process.env.AI_GATEWAY_API_KEY,
    corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:3000",
  }
}

export function requireChatEnv(env: ServerEnv): {
  convexUrl: string
  clerkSecretKey: string
} {
  if (!env.convexUrl || !env.clerkSecretKey) {
    throw new Error(
      "Chat requires CONVEX_URL and CLERK_SECRET_KEY on the agent server",
    )
  }
  return {
    convexUrl: env.convexUrl,
    clerkSecretKey: env.clerkSecretKey,
  }
}
