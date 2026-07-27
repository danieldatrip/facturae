import { useAuth, useUser } from "@clerk/clerk-react"
import type { ReactNode } from "react"
import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react"
import type { MeResponse } from "shared/types"

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:3000"

type AccountContextValue = ReturnType<typeof useMe>

type AccountProviderProps = {
  children: ReactNode
}

const AccountContext = createContext<AccountContextValue | null>(null)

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

function useMe() {
  const { isLoaded, isSignedIn } = useAuth()
  const authFetch = useAuthenticatedFetch()
  const [user, setUser] = useState<MeResponse["user"] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!isLoaded) {
      return
    }

    if (!isSignedIn) {
      setUser(null)
      setError(null)
      setIsLoading(false)
      return
    }

    setIsLoading(true)
    setError(null)

    try {
      const response = await authFetch(`${apiBaseUrl}/me`)
      const payload = (await response.json()) as MeResponse

      if (!response.ok) {
        throw new Error("No se pudo cargar tu cuenta.")
      }

      setUser(payload.user)
    } catch (requestError) {
      setUser(null)
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo cargar tu cuenta.",
      )
    } finally {
      setIsLoading(false)
    }
  }, [authFetch, isLoaded, isSignedIn])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void reload()
    }, 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [reload])

  return {
    error,
    isLoading: !isLoaded || isLoading,
    reload,
    user,
  }
}

export function AccountProvider({ children }: AccountProviderProps) {
  const account = useMe()

  return createElement(
    AccountContext.Provider,
    { value: account },
    children,
  )
}

export function useAccount() {
  const account = useContext(AccountContext)

  if (!account) {
    throw new Error("useAccount debe usarse dentro de AccountProvider.")
  }

  return account
}