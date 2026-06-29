import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose"

type HeadersLike = Record<string, string | undefined>

export type VerifiedClerkToken = {
  claims: JWTPayload
  clerkUserId: string
  email: string | null
  fullName: string | null
  phoneNumber: string | null
}

export class AuthConfigurationError extends Error {
  override name = "AuthConfigurationError"
}

export class UnauthorizedError extends Error {
  override name = "UnauthorizedError"
}

const jwksByIssuer = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

function getClerkIssuer(): string {
  const issuer = process.env.CLERK_JWT_ISSUER?.trim()

  if (!issuer) {
    throw new AuthConfigurationError("CLERK_JWT_ISSUER no esta definido.")
  }

  return issuer.replace(/\/$/, "")
}

function getJwks(issuer: string) {
  const cached = jwksByIssuer.get(issuer)
  if (cached) return cached

  const jwksUrl = new URL(`${issuer}/.well-known/jwks.json`)
  const jwks = createRemoteJWKSet(jwksUrl)

  jwksByIssuer.set(issuer, jwks)

  return jwks
}

function getStringClaim(payload: JWTPayload, keys: string[]): string | null {
  for (const key of keys) {
    const value = payload[key]

    if (typeof value === "string" && value.trim()) {
      return value
    }
  }

  return null
}

function getFullName(payload: JWTPayload): string | null {
  const fullName = getStringClaim(payload, ["name", "full_name"])
  if (fullName) return fullName

  const firstName = getStringClaim(payload, ["first_name", "given_name"])
  const lastName = getStringClaim(payload, ["last_name", "family_name"])
  const parts = [firstName, lastName].filter(Boolean)

  return parts.length > 0 ? parts.join(" ") : null
}

export function getBearerToken(headers: HeadersLike | undefined): string | null {
  if (!headers) return null

  const authorization = Object.entries(headers).find(
    ([key]) => key.toLowerCase() === "authorization",
  )?.[1]

  if (!authorization) return null

  const match = authorization.match(/^Bearer\s+(.+)$/i)

  return match?.[1]?.trim() || null
}

export async function verifyClerkToken(
  token: string,
): Promise<VerifiedClerkToken> {
  const issuer = getClerkIssuer()

  try {
    const { payload } = await jwtVerify(token, getJwks(issuer), { issuer })

    if (!payload.sub) {
      throw new UnauthorizedError("El token no incluye usuario.")
    }

    return {
        claims: payload,
        clerkUserId: payload.sub,
        email: getStringClaim(payload, [
            "email",
            "email_address",
            "primary_email_address",
        ]),
        fullName: getFullName(payload),
        phoneNumber: getStringClaim(payload, [
            "phone_number",
            "primary_phone_number",
        ]),
    }
  } catch (error) {
    if (error instanceof AuthConfigurationError) throw error
    if (error instanceof UnauthorizedError) throw error

    throw new UnauthorizedError("Token invalido o expirado.")
  }
}