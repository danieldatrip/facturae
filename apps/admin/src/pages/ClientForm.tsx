import { useCallback, useEffect, useState } from "react"
import { ArrowLeft, LoaderCircle } from "lucide-react"
import { Link, useNavigate, useParams } from "react-router-dom"
import type { ClientResponse, ClientSaveInput } from "shared/types"

import { Button } from "@/components/ui/button"
import { useAuthenticatedFetch } from "@/lib/auth"

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:3000"

const emptyDraft: ClientSaveInput = {
  rfc: "",
  legal_name: "",
  tax_regime: "",
  postal_code: "",
  default_cfdi_use: "",
  email: "",
  whatsapp_number: "",
}

type TextFieldProps = {
  hint?: string
  id: string
  label: string
  onChange: (value: string) => void
  required?: boolean
  type?: "text" | "email" | "tel"
  value: string
}

function TextField({
  hint,
  id,
  label,
  onChange,
  required = false,
  type = "text",
  value,
}: TextFieldProps) {
  return (
    <label htmlFor={id} className="block">
      <span className="text-sm font-medium text-slate-800">{label}</span>
      <input
        id={id}
        type={type}
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
      />
      {hint ? (
        <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      ) : null}
    </label>
  )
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

export function ClientForm() {
  const { id } = useParams<{ id: string }>()
  const isEditing = Boolean(id)
  const authFetch = useAuthenticatedFetch()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<ClientSaveInput>(emptyDraft)
  const [error, setError] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(isEditing)
  const [isSaving, setIsSaving] = useState(false)

  const loadClient = useCallback(async () => {
    if (!id) {
      return
    }

    setIsLoading(true)
    setLoadError(null)

    try {
      const response = await authFetch(`${apiBaseUrl}/clients/${id}`)
      const payload = (await response.json().catch(() => null)) as unknown

      if (!response.ok) {
        throw new Error(
          responseError(payload, "No se pudo cargar el cliente."),
        )
      }

      const { client } = payload as ClientResponse

      setDraft({
        rfc: client.rfc,
        legal_name: client.legal_name,
        tax_regime: client.tax_regime ?? "",
        postal_code: client.postal_code ?? "",
        default_cfdi_use: client.default_cfdi_use ?? "",
        email: client.email ?? "",
        whatsapp_number: client.whatsapp_number ?? "",
      })
    } catch (requestError) {
      setLoadError(
        requestErrorMessage(requestError, "No se pudo cargar el cliente."),
      )
    } finally {
      setIsLoading(false)
    }
  }, [authFetch, id])

  useEffect(() => {
    if (!id) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      void loadClient()
    }, 0)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [id, loadClient])

  function updateField(field: keyof ClientSaveInput, value: string) {
    setDraft((current) => ({
      ...current,
      [field]: value,
    }))
  }

  async function saveClient() {
    setIsSaving(true)
    setError(null)

    try {
      const response = await authFetch(
        isEditing ? `${apiBaseUrl}/clients/${id}` : `${apiBaseUrl}/clients`,
        {
          method: isEditing ? "PUT" : "POST",
          headers: {
            "content-type": "application/json",
          },
          body: JSON.stringify(draft),
        },
      )
      const payload = (await response.json().catch(() => null)) as unknown

      if (!response.ok) {
        throw new Error(
          responseError(payload, "No se pudo guardar el cliente."),
        )
      }

      navigate("/clients")
    } catch (requestError) {
      setError(
        requestErrorMessage(requestError, "No se pudo guardar el cliente."),
      )
    } finally {
      setIsSaving(false)
    }
  }

  const missingRequired =
    !draft.rfc.trim() ||
    !draft.legal_name.trim() ||
    !draft.tax_regime.trim() ||
    !draft.postal_code.trim()

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <section className="border-b border-slate-200 pb-6">
        <Link
          to="/clients"
          className="inline-flex items-center gap-1.5 text-sm text-slate-600 transition-colors hover:text-slate-950"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Volver a clientes
        </Link>
        <h1 className="mt-4 text-2xl font-semibold text-slate-950">
          {isEditing ? "Editar cliente" : "Nuevo cliente"}
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Los datos fiscales se validan con el SAT via Facturapi al guardar.
        </p>
      </section>

      {isLoading ? (
        <div className="flex items-center justify-center rounded-md border bg-white py-16">
          <LoaderCircle
            className="h-6 w-6 animate-spin text-emerald-600"
            aria-label="Cargando cliente"
          />
        </div>
      ) : loadError ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-red-200 bg-red-50 p-6">
          <p className="text-sm text-red-700" role="alert">
            {loadError}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => void loadClient()}
          >
            Reintentar
          </Button>
        </div>
      ) : (
        <form
          className="rounded-md border bg-white p-6"
          onSubmit={(event) => {
            event.preventDefault()
            void saveClient()
          }}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField
                id="legal-name"
                label="Razon social"
                required
                value={draft.legal_name}
                onChange={(value) => updateField("legal_name", value)}
                hint="Sin regimen societario (S.A. de C.V., etc.), como aparece en la Constancia."
              />
            </div>
            <TextField
              id="rfc"
              label="RFC"
              required
              value={draft.rfc}
              onChange={(value) => updateField("rfc", value)}
            />
            <TextField
              id="tax-regime"
              label="Regimen fiscal"
              required
              value={draft.tax_regime}
              onChange={(value) => updateField("tax_regime", value)}
              hint="Clave de tres digitos del SAT, ej. 601."
            />
            <TextField
              id="postal-code"
              label="Codigo postal"
              required
              value={draft.postal_code}
              onChange={(value) => updateField("postal_code", value)}
              hint="CP del domicilio fiscal del cliente."
            />
            <TextField
              id="default-cfdi-use"
              label="Uso de CFDI preferido"
              value={draft.default_cfdi_use}
              onChange={(value) => updateField("default_cfdi_use", value)}
              hint="Opcional, ej. G03. Se puede elegir al facturar."
            />
            <TextField
              id="email"
              label="Correo electronico"
              type="email"
              value={draft.email}
              onChange={(value) => updateField("email", value)}
              hint="Opcional. Para enviarle sus facturas."
            />
            <TextField
              id="whatsapp-number"
              label="WhatsApp"
              type="tel"
              value={draft.whatsapp_number}
              onChange={(value) => updateField("whatsapp_number", value)}
              hint="Opcional, con codigo de pais, ej. 5215512345678."
            />
          </div>

          {error ? (
            <p className="mt-5 text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}

          <div className="mt-6 flex justify-end gap-3 border-t border-slate-200 pt-6">
            <Button asChild type="button" variant="outline">
              <Link to="/clients">Cancelar</Link>
            </Button>
            <Button type="submit" disabled={missingRequired || isSaving}>
              {isSaving ? (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              ) : null}
              {isEditing ? "Guardar cambios" : "Crear cliente"}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
