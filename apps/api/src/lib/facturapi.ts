import type {
  ClientSaveInput,
  FacturapiCertificateMetadata,
  FiscalProfileDraft,
} from "shared/types"

import { getFacturapiUserKey } from "./secrets"

const facturapiBaseUrl = "https://www.facturapi.io/v2"

let facturapiUserKeyPromise: Promise<string> | undefined

export class FacturapiRequestError extends Error {
  override name = "FacturapiRequestError"

  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message)
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null
  }

  return value as Record<string, unknown>
}

function readString(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) {
    return null
  }

  return value.trim()
}

function parseDate(value: unknown): Date | null {
  const text = readString(value)

  if (!text) {
    return null
  }

  const date = new Date(text)

  return Number.isNaN(date.getTime()) ? null : date
}

function optionalText(value: string): string | undefined {
  const text = value.trim()

  return text || undefined
}

function responseErrorMessage(body: unknown): string {
  const payload = asRecord(body)

  if (!payload) {
    return "Facturapi rechazo la solicitud."
  }

  return (
    readString(payload.message) ??
    readString(payload.error) ??
    "Facturapi rechazo la solicitud."
  )
}

async function getCachedFacturapiUserKey(): Promise<string> {
  if (!facturapiUserKeyPromise) {
    facturapiUserKeyPromise = getFacturapiUserKey()
  }

  try {
    return await facturapiUserKeyPromise
  } catch (error) {
    facturapiUserKeyPromise = undefined
    throw error
  }
}

// Sin `apiKey` usa la user key (endpoints /organizations); las llamadas a
// /customers e /invoices requieren la API key de la organizacion del emisor.
async function facturapiRequest(
  path: string,
  init: RequestInit = {},
  apiKey?: string,
): Promise<unknown> {
  const headers = new Headers(init.headers)

  headers.set(
    "authorization",
    `Bearer ${apiKey ?? (await getCachedFacturapiUserKey())}`,
  )

  const response = await fetch(`${facturapiBaseUrl}${path}`, {
    ...init,
    headers,
  })

  const responseText = await response.text()
  let responseBody: unknown = null

  if (responseText) {
    try {
      responseBody = JSON.parse(responseText) as unknown
    } catch {
      responseBody = null
    }
  }

  if (!response.ok) {
    throw new FacturapiRequestError(
      response.status,
      responseErrorMessage(responseBody),
    )
  }

  return responseBody
}

function requireResponseString(body: unknown, field: string): string {
  const payload = asRecord(body)
  const value = payload ? readString(payload[field]) : null

  if (!value) {
    throw new Error(`Facturapi no devolvio ${field}.`)
  }

  return value
}

function fileBlob(contents: Uint8Array): Blob {
  return new Blob([new Uint8Array(contents).buffer], {
    type: "application/octet-stream",
  })
}

export async function createFacturapiOrganization(
  commercialName: string,
): Promise<string> {
  const response = await facturapiRequest("/organizations", {
    body: JSON.stringify({
      name: commercialName.trim(),
    }),
    headers: {
      "content-type": "application/json",
    },
    method: "POST",
  })

  return requireResponseString(response, "id")
}

export async function updateFacturapiOrganizationLegal(
  organizationId: string,
  commercialName: string,
  draft: FiscalProfileDraft,
): Promise<void> {
  await facturapiRequest(`/organizations/${organizationId}/legal`, {
    body: JSON.stringify({
      name: commercialName.trim(),
      legal_name: draft.legal_name.trim(),
      tax_system: draft.tax_regime.trim(),
      address: {
        street: draft.address.street.trim(),
        exterior: optionalText(draft.address.exterior),
        interior: optionalText(draft.address.interior),
        neighborhood: optionalText(draft.address.neighborhood),
        city: optionalText(draft.address.city),
        municipality: optionalText(draft.address.municipality),
        zip: draft.postal_code.trim(),
        state: optionalText(draft.address.state),
      },
    }),
    headers: {
      "content-type": "application/json",
    },
    method: "PUT",
  })
}

export async function uploadFacturapiCertificate(
  organizationId: string,
  cer: Uint8Array,
  key: Uint8Array,
  password: string,
): Promise<FacturapiCertificateMetadata> {
  const form = new FormData()

  form.append("cer", fileBlob(cer), "certificate.cer")
  form.append("key", fileBlob(key), "certificate.key")
  form.append("password", password)

  const response = await facturapiRequest(
    `/organizations/${organizationId}/certificate`,
    {
      body: form,
      method: "PUT",
    },
  )

  const organization = asRecord(response)
  const certificate = organization
    ? asRecord(organization.certificate)
    : null

  return {
    certificate_serial: certificate
      ? readString(certificate.serial_number)
      : null,
    certificate_expires_at: certificate
      ? parseDate(certificate.expires_at)
      : null,
  }
}

// Crear/actualizar el customer en Facturapi ES la validacion contra el SAT:
// si los datos fiscales del receptor no cuadran, Facturapi responde 4xx con
// mensaje en espanol (ver docs/design/facturapi-errors.md).
//
// Limitacion verificada contra el sandbox (2026-08-04): el PUT de customers es
// parcial y Facturapi conserva el email anterior aunque se envie null o "" —
// un email no se puede limpiar, solo reemplazar. La BD es la fuente de verdad
// del cliente; ninguna fase debe usar el email almacenado en el customer de
// Facturapi como destino de entrega.
function customerPayload(draft: ClientSaveInput): Record<string, unknown> {
  return {
    legal_name: draft.legal_name.trim(),
    tax_id: draft.rfc.trim().toUpperCase(),
    tax_system: draft.tax_regime.trim(),
    email: optionalText(draft.email),
    address: {
      zip: draft.postal_code.trim(),
    },
  }
}

export async function createFacturapiCustomer(
  organizationApiKey: string,
  draft: ClientSaveInput,
): Promise<string> {
  const response = await facturapiRequest(
    "/customers",
    {
      body: JSON.stringify(customerPayload(draft)),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    },
    organizationApiKey,
  )

  return requireResponseString(response, "id")
}

export async function updateFacturapiCustomer(
  organizationApiKey: string,
  customerId: string,
  draft: ClientSaveInput,
): Promise<void> {
  await facturapiRequest(
    `/customers/${customerId}`,
    {
      body: JSON.stringify(customerPayload(draft)),
      headers: {
        "content-type": "application/json",
      },
      method: "PUT",
    },
    organizationApiKey,
  )
}

export async function getFacturapiOrganizationTestApiKey(
  organizationId: string,
): Promise<string> {
  const response = await facturapiRequest(
    `/organizations/${organizationId}/apikeys/test`,
  )

  const apiKey = readString(response)

  if (!apiKey) {
    throw new Error("Facturapi no devolvio una API key de prueba.")
  }

  return apiKey
}