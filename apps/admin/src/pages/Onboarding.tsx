import { useState } from "react"
import { FileText, LoaderCircle, Upload, X } from "lucide-react"
import { useNavigate } from "react-router-dom"
import type {
  FiscalProfileDraft,
  OnboardingExtractResponse,
  OnboardingSaveResponse,
} from "shared/types"

import { Button } from "@/components/ui/button"
import {
  AccountMenu,
  useAccount,
  useAuthenticatedFetch,
} from "@/lib/auth"

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? "http://127.0.0.1:3000"

const maxCsfSizeBytes = 5 * 1024 * 1024
const maxCsdSizeBytes = 5 * 1024 * 1024

function isPdf(file: File): boolean {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  )
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onerror = () => {
      reject(
        new Error("No se pudo leer la Constancia de Situacion Fiscal."),
      )
    }

    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(
          new Error("No se pudo leer la Constancia de Situacion Fiscal."),
        )
        return
      }

      const separator = reader.result.indexOf(",")

      if (separator === -1) {
        reject(
          new Error("No se pudo leer la Constancia de Situacion Fiscal."),
        )
        return
      }

      resolve(reader.result.slice(separator + 1))
    }

    reader.readAsDataURL(file)
  })
}

type TextFieldProps = {
  id: string
  label: string
  onChange: (value: string) => void
  required?: boolean
  value: string
}

function TextField({
  id,
  label,
  onChange,
  required = false,
  value,
}: TextFieldProps) {
  return (
    <label htmlFor={id} className="block">
      <span className="text-sm font-medium text-slate-800">{label}</span>
      <input
        id={id}
        type="text"
        required={required}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
      />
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

export function Onboarding() {
    const authFetch = useAuthenticatedFetch()
    const navigate = useNavigate()
    const { reload } = useAccount()
    const [csf, setCsf] = useState<File | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [extraction, setExtraction] =
        useState<OnboardingExtractResponse | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [draft, setDraft] = useState<FiscalProfileDraft | null>(null)
    const [step, setStep] = useState<1 | 2 | 3>(1)
    const [cer, setCer] = useState<File | null>(null)
    const [key, setKey] = useState<File | null>(null)
    const [csdPassword, setCsdPassword] = useState("")
    const [isSaving, setIsSaving] = useState(false)

  function selectCsf(file: File | null) {
    setError(null)
    setExtraction(null)
    setDraft(null)
    setStep(1)
    setCer(null)
    setKey(null)
    setCsdPassword("")

    if (!file) {
      setCsf(null)
      return
    }

    if (!isPdf(file)) {
      setCsf(null)
      setError("Selecciona un archivo PDF.")
      return
    }

    if (file.size > maxCsfSizeBytes) {
      setCsf(null)
      setError("La Constancia no puede exceder 5 MB.")
      return
    }

    setCsf(file)
  }

    function updateDraftField(
        field: Exclude<keyof FiscalProfileDraft, "address">,
        value: string,
    ) {
        setDraft((current) =>
            current
                ? {
                    ...current,
                    [field]: value,
                  }
                : current,
        )
    }

    function updateAddressField(
        field: keyof FiscalProfileDraft["address"],
        value: string,
    ) {
        setDraft((current) =>
            current
                ? {
                    ...current,
                    address: {
                        ...current.address,
                        [field]: value,
                    },
                }
            : current,
        )
    }

  async function extractCsf() {
    if (!csf) {
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
        const request: RequestInit = {
            method: "POST",
        }

        if (import.meta.env.DEV) {
            request.body = JSON.stringify({
                csf_base64: await readFileAsBase64(csf),
            })
        request.headers = {
            "content-type": "application/json",
        }
        } else {
            const form = new FormData()
            form.append("csf", csf)
            request.body = form
        }

        const response = await authFetch(
            `${apiBaseUrl}/onboarding/extract`,
            request,
            )
      
      const payload = (await response.json()) as unknown

      if (!response.ok) {
        throw new Error(
            responseError(
                payload,
                "No se pudo procesar la Constancia de Situacion Fiscal.",
            ),
        )
      }

      const extracted = payload as OnboardingExtractResponse

      setExtraction(extracted)
      setDraft({
        rfc: extracted.data.rfc,
        legal_name: extracted.data.legal_name,
        tax_regime: extracted.data.tax_regime,
        postal_code: extracted.data.postal_code,
        address: {
            ...extracted.data.address,
        },
    })
    setStep(2)
      
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo procesar la Constancia de Situacion Fiscal.",
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function selectCsdFile(
    field: "cer" | "key",
    file: File | null,
  ) {
    setError(null)

    if (!file) {
      if (field === "cer") {
        setCer(null)
      } else {
        setKey(null)
      }
      return
    }

    if (!file.name.toLowerCase().endsWith(`.${field}`)) {
      setError(`Selecciona un archivo .${field} valido.`)
      return
    }

    if (file.size > maxCsdSizeBytes) {
      setError(`El archivo .${field} no puede exceder 5 MB.`)
      return
    }

    if (field === "cer") {
      setCer(file)
    } else {
      setKey(file)
    }
  }

  async function saveOnboarding() {
    if (!draft || !extraction || !cer || !key || !csdPassword) {
      return
    }

    setIsSaving(true)
    setError(null)

    try {
      const request: RequestInit = {
        method: "POST",
      }

      if (import.meta.env.DEV) {
        const [cerBase64, keyBase64] = await Promise.all([
          readFileAsBase64(cer),
          readFileAsBase64(key),
        ])

        request.headers = {
          "content-type": "application/json",
        }
        request.body = JSON.stringify({
          extraction_id: extraction.extraction_id,
          rfc: draft.rfc,
          legal_name: draft.legal_name,
          tax_regime: draft.tax_regime,
          postal_code: draft.postal_code,
          address_street: draft.address.street,
          address_exterior: draft.address.exterior,
          address_interior: draft.address.interior,
          address_neighborhood: draft.address.neighborhood,
          address_city: draft.address.city,
          address_municipality: draft.address.municipality,
          address_state: draft.address.state,
          csd_password: csdPassword,
          cer_file_name: cer.name,
          cer_base64: cerBase64,
          key_file_name: key.name,
          key_base64: keyBase64,
        })
      } else {
        const form = new FormData()

        form.append("extraction_id", extraction.extraction_id)
        form.append("rfc", draft.rfc)
        form.append("legal_name", draft.legal_name)
        form.append("tax_regime", draft.tax_regime)
        form.append("postal_code", draft.postal_code)
        form.append("address_street", draft.address.street)
        form.append("address_exterior", draft.address.exterior)
        form.append("address_interior", draft.address.interior)
        form.append("address_neighborhood", draft.address.neighborhood)
        form.append("address_city", draft.address.city)
        form.append("address_municipality", draft.address.municipality)
        form.append("address_state", draft.address.state)
        form.append("csd_password", csdPassword)
        form.append("cer", cer)
        form.append("key", key)

        request.body = form
      }

      const response = await authFetch(
        `${apiBaseUrl}/onboarding/save`,
        request,
      )
      const payload = (await response.json()) as unknown

      if (!response.ok) {
        throw new Error(
          responseError(
            payload,
            "No se pudo completar el onboarding fiscal.",
          ),
        )
      }

      const result = payload as OnboardingSaveResponse

      if (!result.onboarding_completed) {
        throw new Error("No se pudo completar el onboarding fiscal.")
      }

      await reload()
      navigate("/dashboard", { replace: true })
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "No se pudo completar el onboarding fiscal.",
      )
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      <main className="mx-auto w-full max-w-3xl">
        <header className="border-b border-slate-200 pb-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-emerald-600 text-white">
                <FileText className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-semibold text-slate-950">
                  Configura tu emisor
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Paso {step} de 3
                </p>
              </div>
            </div>

            <AccountMenu />
          </div>
        </header>

        {step === 1 ? (
          <section className="pt-8" aria-labelledby="csf-heading">
            <h2
              id="csf-heading"
              className="text-lg font-semibold text-slate-950"
            >
              Constancia de Situacion Fiscal
            </h2>

            <label
              htmlFor="csf"
              className="mt-4 flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-white px-6 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40"
            >
              <Upload
                className="h-7 w-7 text-emerald-600"
                aria-hidden="true"
              />
              <span className="mt-3 text-sm font-medium text-slate-900">
                Seleccionar PDF
              </span>
              <span className="mt-1 text-xs text-slate-500">
                Maximo 5 MB
              </span>
              <input
                id="csf"
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                onChange={(event) =>
                  selectCsf(event.target.files?.[0] ?? null)
                }
              />
            </label>

            {csf ? (
              <div className="mt-4 flex items-center justify-between gap-4 rounded-md border bg-white p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <FileText className="h-5 w-5 shrink-0 text-emerald-600" />
                  <p className="truncate text-sm font-medium text-slate-900">
                    {csf.name}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar archivo"
                  title="Quitar archivo"
                  onClick={() => selectCsf(null)}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ) : null}

            {error ? (
              <p className="mt-4 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-6 flex justify-end">
              <Button
                type="button"
                disabled={!csf || isSubmitting}
                onClick={() => void extractCsf()}
              >
                {isSubmitting ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Continuar
              </Button>
            </div>
          </section>
        ) : null}

        {step === 2 && draft && extraction ? (
          <section className="pt-8" aria-labelledby="fiscal-heading">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
              <div>
                <h2
                  id="fiscal-heading"
                  className="text-lg font-semibold text-slate-950"
                >
                  Revisa tus datos fiscales
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Corrige cualquier dato antes de continuar.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(1)}
              >
                Cambiar constancia
              </Button>
            </div>

            <form
              className="mt-6 space-y-8"
              onSubmit={(event) => {
                event.preventDefault()
                setError(null)
                setStep(3)
              }}
            >
              <div className="grid gap-5 sm:grid-cols-2">
                <TextField
                  id="rfc"
                  label="RFC"
                  required
                  value={draft.rfc}
                  onChange={(value) => updateDraftField("rfc", value)}
                />
                <TextField
                  id="tax-regime"
                  label="Regimen fiscal"
                  required
                  value={draft.tax_regime}
                  onChange={(value) => updateDraftField("tax_regime", value)}
                />
                <div className="sm:col-span-2">
                  <TextField
                    id="legal-name"
                    label="Razon social"
                    required
                    value={draft.legal_name}
                    onChange={(value) =>
                      updateDraftField("legal_name", value)
                    }
                  />
                </div>
                <TextField
                  id="postal-code"
                  label="Codigo postal"
                  required
                  value={draft.postal_code}
                  onChange={(value) =>
                    updateDraftField("postal_code", value)
                  }
                />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-950">
                  Domicilio fiscal
                </h3>

                <div className="mt-4 grid gap-5 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <TextField
                      id="address-street"
                      label="Calle"
                      required
                      value={draft.address.street}
                      onChange={(value) =>
                        updateAddressField("street", value)
                      }
                    />
                  </div>
                  <TextField
                    id="address-exterior"
                    label="Numero exterior"
                    value={draft.address.exterior}
                    onChange={(value) =>
                      updateAddressField("exterior", value)
                    }
                  />
                  <TextField
                    id="address-interior"
                    label="Numero interior"
                    value={draft.address.interior}
                    onChange={(value) =>
                      updateAddressField("interior", value)
                    }
                  />
                  <TextField
                    id="address-neighborhood"
                    label="Colonia"
                    value={draft.address.neighborhood}
                    onChange={(value) =>
                      updateAddressField("neighborhood", value)
                    }
                  />
                  <TextField
                    id="address-city"
                    label="Ciudad"
                    value={draft.address.city}
                    onChange={(value) =>
                      updateAddressField("city", value)
                    }
                  />
                  <TextField
                    id="address-municipality"
                    label="Municipio o alcaldia"
                    required
                    value={draft.address.municipality}
                    onChange={(value) =>
                      updateAddressField("municipality", value)
                    }
                  />
                  <TextField
                    id="address-state"
                    label="Estado"
                    required
                    value={draft.address.state}
                    onChange={(value) =>
                      updateAddressField("state", value)
                    }
                  />
                </div>
              </div>

              <div className="flex justify-end border-t border-slate-200 pt-6">
                <Button type="submit">Continuar</Button>
              </div>
            </form>
          </section>
        ) : null}

        {step === 3 && draft && extraction ? (
          <section className="pt-8" aria-labelledby="csd-heading">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
              <div>
                <h2
                  id="csd-heading"
                  className="text-lg font-semibold text-slate-950"
                >
                  Certificado de Sello Digital
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Archivos .cer, .key y contrasena.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                onClick={() => setStep(2)}
              >
                Revisar datos
              </Button>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <label
                htmlFor="cer"
                className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-white px-4 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40"
              >
                <Upload
                  className="h-6 w-6 text-emerald-600"
                  aria-hidden="true"
                />
                <span className="mt-2 text-sm font-medium text-slate-900">
                  Archivo .cer
                </span>
                <input
                  id="cer"
                  type="file"
                  accept=".cer"
                  className="sr-only"
                  onChange={(event) =>
                    selectCsdFile("cer", event.target.files?.[0] ?? null)
                  }
                />
              </label>

              <label
                htmlFor="key"
                className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-slate-300 bg-white px-4 text-center transition-colors hover:border-emerald-500 hover:bg-emerald-50/40"
              >
                <Upload
                  className="h-6 w-6 text-emerald-600"
                  aria-hidden="true"
                />
                <span className="mt-2 text-sm font-medium text-slate-900">
                  Archivo .key
                </span>
                <input
                  id="key"
                  type="file"
                  accept=".key"
                  className="sr-only"
                  onChange={(event) =>
                    selectCsdFile("key", event.target.files?.[0] ?? null)
                  }
                />
              </label>
            </div>

            {cer ? (
              <div className="mt-4 flex items-center justify-between gap-4 rounded-md border bg-white p-4">
                <p className="truncate text-sm font-medium text-slate-900">
                  {cer.name}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar archivo CER"
                  title="Quitar archivo CER"
                  onClick={() => selectCsdFile("cer", null)}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ) : null}

            {key ? (
              <div className="mt-4 flex items-center justify-between gap-4 rounded-md border bg-white p-4">
                <p className="truncate text-sm font-medium text-slate-900">
                  {key.name}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Quitar archivo KEY"
                  title="Quitar archivo KEY"
                  onClick={() => selectCsdFile("key", null)}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ) : null}

            <label htmlFor="csd-password" className="mt-5 block">
              <span className="text-sm font-medium text-slate-800">
                Contrasena del certificado
              </span>
              <input
                id="csd-password"
                type="password"
                autoComplete="off"
                value={csdPassword}
                onChange={(event) => setCsdPassword(event.target.value)}
                className="mt-2 h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-950 outline-none transition-colors focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
              />
            </label>

            {error ? (
              <p className="mt-4 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-6 flex justify-end border-t border-slate-200 pt-6">
              <Button
                type="button"
                disabled={!cer || !key || !csdPassword || isSaving}
                onClick={() => void saveOnboarding()}
              >
                {isSaving ? (
                  <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                ) : null}
                Finalizar configuracion
              </Button>
            </div>
          </section>
        ) : null}
      </main>
    </div>
  )
}