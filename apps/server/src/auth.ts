import { verifyToken } from "@clerk/backend"

export async function requireBearerUserId(
  authorizationHeader: string | undefined,
  clerkSecretKey: string,
): Promise<{ userId: string; token: string }> {
  if (!authorizationHeader?.startsWith("Bearer ")) {
    throw new AuthError("Missing Bearer token")
  }
  const token = authorizationHeader.slice("Bearer ".length).trim()
  if (!token) {
    throw new AuthError("Empty Bearer token")
  }

  try {
    const payload = await verifyToken(token, { secretKey: clerkSecretKey })
    if (!payload.sub) {
      throw new AuthError("Token missing subject")
    }
    return { userId: payload.sub, token }
  } catch (error) {
    if (error instanceof AuthError) {
      throw error
    }
    throw new AuthError("Invalid token")
  }
}

export class AuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "AuthError"
  }
}
