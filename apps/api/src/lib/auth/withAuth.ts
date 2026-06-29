import { upsertUserFromAuth, type UserForMe } from "../users"

import {
  AuthConfigurationError,
  getBearerToken,
  UnauthorizedError,
  verifyClerkToken,
} from "./verifyToken"



type HeadersLike = Record<string, string | undefined>

export type LambdaResponse = {
  statusCode: number
  headers: Record<string, string>
  body: string
}

export type ApiGatewayEvent = {
  headers?: HeadersLike
}

export type AuthContext = {
  clerk_user_id: string
  user_id: string
  user: UserForMe
}

export type AuthenticatedEvent<TEvent extends ApiGatewayEvent = ApiGatewayEvent> =
  TEvent & {
    auth: AuthContext
  }

export type AuthenticatedHandler<TEvent extends ApiGatewayEvent = ApiGatewayEvent> = (
  event: AuthenticatedEvent<TEvent>,
) => Promise<LambdaResponse>

export const jsonHeaders = {
  "access-control-allow-origin": "*",
  "content-type": "application/json",
}

function json(statusCode: number, body: Record<string, unknown>): LambdaResponse {
  return {
    body: JSON.stringify(body),
    headers: jsonHeaders,
    statusCode,
  }
}

export function withAuth<TEvent extends ApiGatewayEvent>(
  handler: AuthenticatedHandler<TEvent>,
) {
  return async (event: TEvent): Promise<LambdaResponse> => {
    try {
      const token = getBearerToken(event.headers)

      if (!token) {
        throw new UnauthorizedError("Falta header Authorization Bearer.")
      }

const clerkAuth = await verifyClerkToken(token)

        const user = await upsertUserFromAuth({
            clerkUserId: clerkAuth.clerkUserId,
            email: clerkAuth.email,
            fullName: clerkAuth.fullName,
            phoneNumber: clerkAuth.phoneNumber,
        })

        return handler({
            ...event,
            auth: {
                clerk_user_id: clerkAuth.clerkUserId,
                user,
                user_id: user.id,
            },
        })
    } catch (error) {
      if (error instanceof AuthConfigurationError) {
        console.error(error.message)
        return json(500, { error: "Auth no configurado." })
      }

      if (error instanceof UnauthorizedError) {
        return json(401, { error: "No autorizado." })
      }

      console.error(
        error instanceof Error ? error.message : "Error inesperado en auth.",
      )

      return json(500, { error: "Error interno." })
    }
  }
}