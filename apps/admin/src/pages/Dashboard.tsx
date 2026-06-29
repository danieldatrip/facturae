import { useState } from "react"
import type { MeResponse } from "shared/types"
import {useAuthenticatedFetch, useCurrentAccount } from "@/lib/auth"

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:3000"

export function Dashboard() {
  const account = useCurrentAccount()
  const authFetch = useAuthenticatedFetch()
  const [result, setResult] = useState<string>("Sin probar todavia.")

  async function testMe() {
    setResult("Consultando /me...")

    try {
      const response = await authFetch(`${apiBaseUrl}/me`)
      const payload = (await response.json()) as MeResponse

      setResult(
        JSON.stringify(
          {
            status: response.status,
            body: payload,
          },
          null,
          2,
        ),
      )
    } catch (error) {
      setResult(
        error instanceof Error
          ? `Error: ${error.message}`
          : "Error desconocido llamando /me.",
      )
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <section>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sesion activa para {account.label}.
        </p>

        <button
          type="button"
          className="mt-6 rounded-md bg-slate-950 px-4 py-2 text-sm font-medium text-white"
          onClick={() => void testMe()}
        >
          Probar /me
        </button>

        <pre className="mt-4 rounded-md border bg-white p-4 text-xs">
          {result}
        </pre>
      </section>
    </div>
  )
}