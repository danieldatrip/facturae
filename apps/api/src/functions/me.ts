import type { MeResponse } from "shared/types"
import { jsonHeaders, withAuth } from "../lib/auth/withAuth"

export const handler = withAuth(async (event) => {
  const body: MeResponse = {
    user: event.auth.user,
  }

  return {
    statusCode: 200,
    headers: jsonHeaders,
    body: JSON.stringify(body),
  }
})