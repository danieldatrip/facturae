import { useAuth, useUser } from "@clerk/clerk-react"
import { useCallback } from "react"

export function useCurrentAccount() {
  const { isLoaded, user } = useUser()

  return {
    email: user?.primaryEmailAddress?.emailAddress ?? null,
    fullName: user?.fullName ?? null,
    isLoaded,
    label:
      user?.fullName ??
      user?.primaryEmailAddress?.emailAddress ??
      user?.username ??
      "Usuario",
  }
}

export function useAuthenticatedFetch() {
  const { getToken } = useAuth()

  return useCallback(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const token = await getToken()
      if (!token) {
        throw new Error("No hay una sesion activa.")
      }

      const headers = new Headers(init?.headers)
      headers.set("authorization", `Bearer ${token}`)

      return fetch(input, {
        ...init,
        headers,
      })
    },
    [getToken],
  )
}