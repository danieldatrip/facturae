import { getBearerToken, verifyClerkToken } from "../lib/auth/verifyToken"

type AuthorizerEvent = {
  headers?: Record<string, string | undefined>
  identitySource?: string[]
}

type AuthorizerResponse = {
  context?: Record<string, string>
  isAuthorized: boolean
}

function getTokenFromIdentitySource(identitySource: string[] | undefined) {
  if (!identitySource) return null

  for (const value of identitySource) {
    const bearerMatch = value.match(/^Bearer\s+(.+)$/i)
    if (bearerMatch?.[1]) return bearerMatch[1].trim()

    if (value.split(".").length === 3) return value
  }

  return null
}

export async function handler(
  event: AuthorizerEvent,
): Promise<AuthorizerResponse> {
  const token =
    getBearerToken(event.headers) ??
    getTokenFromIdentitySource(event.identitySource)

  if (!token) {
    return { isAuthorized: false }
  }

  try {
    const auth = await verifyClerkToken(token)

    return {
      context: {
        clerk_user_id: auth.clerkUserId,
      },
      isAuthorized: true,
    }
  } catch (error) {
    console.warn(
      error instanceof Error ? `Auth rechazado: ${error.name}` : "Auth rechazado",
    )

    return { isAuthorized: false }
  }
}