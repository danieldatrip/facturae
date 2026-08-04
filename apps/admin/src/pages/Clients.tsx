import { useCallback, useEffect, useMemo, useState } from "react"
import {
  LoaderCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react"
import { Link } from "react-router-dom"
import type { Client, ClientsListResponse } from "shared/types"

import { Button } from "@/components/ui/button"
import { useAuthenticatedFetch } from "@/lib/auth"
import { cn } from "@/lib/utils"

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:3000"

const validationLabels: Record<Client["validation_status"], string> = {
  valid: "Validado SAT",
  pending: "Pendiente",
  invalid: "Invalido",
}

const validationStyles: Record<Client["validation_status"], string> = {
  valid: "bg-emerald-50 text-emerald-700",
  pending: "bg-slate-100 text-slate-600",
  invalid: "bg-red-50 text-red-700",
}

function responseError(payload: unknown, fallback: string): string {
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error
  }

  return fallback
}

// Un fetch caido lanza TypeError ("Failed to fetch"); al usuario siempre se le
// muestra el fallback en espanol, nunca el mensaje tecnico del runtime.
function requestErrorMessage(requestError: unknown, fallback: string): string {
  if (requestError instanceof Error && !(requestError instanceof TypeError)) {
    return requestError.message
  }

  return fallback
}

export function Clients() {
  const authFetch = useAuthenticatedFetch()
  const [clients, setClients] = useState<Client[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const loadClients = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      const response = await authFetch(`${apiBaseUrl}/clients`)
      const payload = (await response.json().catch(() => null)) as unknown

      if (!response.ok) {
        throw new Error(
          responseError(payload, "No se pudieron cargar tus clientes."),
        )
      }

      setClients((payload as ClientsListResponse).clients)
    } catch (requestError) {
      setClients(null)
      setError(
        requestErrorMessage(
          requestError,
          "No se pudieron cargar tus clientes.",
        ),
      )
    } finally {
      setIsLoading(false)
    }
  }, [authFetch])

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadClients()
    }, 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [loadClients])

  const filteredClients = useMemo(() => {
    if (!clients) {
      return []
    }

    const term = search.trim().toLowerCase()

    if (!term) {
      return clients
    }

    return clients.filter((client) =>
      [client.legal_name, client.rfc, client.email ?? ""].some((value) =>
        value.toLowerCase().includes(term),
      ),
    )
  }, [clients, search])

  async function deleteClient(client: Client) {
    const confirmed = window.confirm(
      `Eliminar al cliente ${client.legal_name}? Dejara de aparecer en tu lista.`,
    )

    if (!confirmed) {
      return
    }

    setDeletingId(client.id)
    setError(null)

    try {
      const response = await authFetch(
        `${apiBaseUrl}/clients/${client.id}`,
        {
          method: "DELETE",
        },
      )
      const payload = (await response.json().catch(() => null)) as unknown

      if (!response.ok) {
        throw new Error(
          responseError(payload, "No se pudo eliminar el cliente."),
        )
      }

      await loadClients()
    } catch (requestError) {
      setError(
        requestErrorMessage(requestError, "No se pudo eliminar el cliente."),
      )
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6">
      <section className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-950">Clientes</h1>
          <p className="mt-2 text-sm text-slate-600">
            Receptores de tus facturas, validados con el SAT via Facturapi.
          </p>
        </div>

        <Button asChild>
          <Link to="/clients/new">
            <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
            Nuevo cliente
          </Link>
        </Button>
      </section>

      <label htmlFor="client-search" className="relative block max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          id="client-search"
          type="search"
          placeholder="Buscar por nombre, RFC o correo"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          className="h-10 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-950 outline-none transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
        />
      </label>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadClients()}
          >
            Reintentar
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex items-center justify-center rounded-md border bg-white py-16">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-emerald-600"
            aria-label="Cargando clientes"
          />
        </div>
      ) : null}

      {!isLoading && clients && clients.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <Users className="h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-4 text-sm font-medium text-slate-900">
            Aun no tienes clientes
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Crea tu primer cliente para empezar a facturar.
          </p>
          <Button asChild className="mt-6">
            <Link to="/clients/new">
              <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
              Nuevo cliente
            </Link>
          </Button>
        </div>
      ) : null}

      {!isLoading && clients && clients.length > 0 ? (
        filteredClients.length === 0 ? (
          <div className="rounded-md border bg-white px-6 py-12 text-center">
            <p className="text-sm text-slate-600">
              Sin resultados para tu busqueda.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border bg-white">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-medium">Cliente</th>
                  <th className="px-4 py-3 font-medium">RFC</th>
                  <th className="px-4 py-3 font-medium">Regimen</th>
                  <th className="px-4 py-3 font-medium">CP</th>
                  <th className="px-4 py-3 font-medium">Validacion</th>
                  <th className="px-4 py-3 text-right font-medium">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredClients.map((client) => (
                  <tr key={client.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-950">
                        {client.legal_name}
                      </p>
                      {client.email ? (
                        <p className="mt-0.5 text-xs text-slate-500">
                          {client.email}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {client.rfc}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {client.tax_regime ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {client.postal_code ?? "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                          validationStyles[client.validation_status],
                        )}
                      >
                        {validationLabels[client.validation_status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link
                            to={`/clients/${client.id}/edit`}
                            aria-label={`Editar a ${client.legal_name}`}
                          >
                            <Pencil
                              className="mr-1.5 h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Editar
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          disabled={deletingId === client.id}
                          onClick={() => void deleteClient(client)}
                          aria-label={`Eliminar a ${client.legal_name}`}
                        >
                          {deletingId === client.id ? (
                            <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          )}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : null}
    </div>
  )
}
