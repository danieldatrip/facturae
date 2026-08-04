import type {
  Client,
  ClientResponse,
  ClientSaveInput,
  ClientsListResponse,
} from "shared/types"

import { CFDI_USE_VALUES } from "shared/types"

import {
  findActiveClientByRfc,
  getActiveClient,
  insertManualClient,
  listActiveClients,
  markClientValidated,
  softDeleteClient,
  updateClientDraft,
} from "../lib/clients"

import { withTransaction } from "../lib/db"

import {
  FacturapiRequestError,
  createFacturapiCustomer,
  updateFacturapiCustomer,
} from "../lib/facturapi"

import { getDefaultFiscalProfile } from "../lib/fiscalProfiles"
import { getOrganizationApiKey } from "../lib/secrets"

import {
  jsonHeaders,
  type ApiGatewayEvent,
  type LambdaResponse,
  withAuth,
} from "../lib/auth/withAuth"

type ClientsEvent = ApiGatewayEvent & {
  body?: string | null
  isBase64Encoded?: boolean
  pathParameters?: Record<string, string | undefined> | null
  requestContext?: {
    http?: {
      method?: string
    }
  }
}

const rfcPattern = /^[A-Z&Ñ]{3,4}\d{6}[A-Z0-9]{3}$/
const taxRegimePattern = /^\d{3}$/
const postalCodePattern = /^\d{5}$/
const cfdiUseValues = new Set<string>(CFDI_USE_VALUES)
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const postgresUniqueViolationCode = "23505"
const clientRfcUniqueIndex = "clients_user_rfc_active_uniq"
const duplicateRfcMessage = "Ya tienes un cliente activo con este RFC."
const notFoundMessage = "Cliente no encontrado."

class ClientValidationError extends Error {
  override name = "ClientValidationError"
}

class ClientNotFoundError extends Error {
  override name = "ClientNotFoundError"

  constructor() {
    super(notFoundMessage)
  }
}

class ClientConflictError extends Error {
  override name = "ClientConflictError"
}

function json(statusCode: number, body: unknown): LambdaResponse {
  return {
    statusCode,
    headers: jsonHeaders,
    body: JSON.stringify(body),
  }
}

function isDuplicateRfcViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false
  }

  const postgresError = error as {
    code?: unknown
    constraint?: unknown
  }

  return (
    postgresError.code === postgresUniqueViolationCode &&
    postgresError.constraint === clientRfcUniqueIndex
  )
}

function userError(error: unknown): { message: string; statusCode: number } {
  if (error instanceof ClientValidationError) {
    return {
      message: error.message,
      statusCode: 400,
    }
  }

  if (error instanceof ClientNotFoundError) {
    return {
      message: error.message,
      statusCode: 404,
    }
  }

  if (error instanceof ClientConflictError || isDuplicateRfcViolation(error)) {
    return {
      message:
        error instanceof ClientConflictError
          ? error.message
          : duplicateRfcMessage,
      statusCode: 409,
    }
  }

  if (error instanceof FacturapiRequestError) {
    // 401/403 = la org api key ya no sirve: problema de configuracion, no del
    // formulario. 429 = rate limit. En ambos casos no exponer el mensaje crudo.
    if (error.statusCode === 401 || error.statusCode === 403) {
      return {
        message:
          "La conexion con Facturapi no esta autorizada. Revisa la configuracion fiscal de tu cuenta.",
        statusCode: 502,
      }
    }

    if (error.statusCode === 429) {
      return {
        message:
          "Facturapi esta recibiendo demasiadas solicitudes. Intenta de nuevo en unos momentos.",
        statusCode: 503,
      }
    }

    if (error.statusCode >= 400 && error.statusCode < 500) {
      return {
        message: error.message,
        statusCode: 400,
      }
    }
  }

  return {
    message: "No se pudo completar la operacion. Intenta de nuevo.",
    statusCode: 502,
  }
}

function requireText(
  payload: Record<string, unknown>,
  fieldName: string,
): string {
  const value = payload[fieldName]
  const text = typeof value === "string" ? value.trim() : ""

  if (!text) {
    throw new ClientValidationError(
      `Falta el campo obligatorio ${fieldName}.`,
    )
  }

  return text
}

function optionalText(
  payload: Record<string, unknown>,
  fieldName: string,
): string {
  const value = payload[fieldName]

  if (value === undefined || value === null) {
    return ""
  }

  if (typeof value !== "string") {
    throw new ClientValidationError(
      `El campo ${fieldName} no tiene el formato esperado.`,
    )
  }

  return value.trim()
}

function parseClientSaveInput(event: ClientsEvent): ClientSaveInput {
  if (!event.body) {
    throw new ClientValidationError("La solicitud no contiene datos.")
  }

  const rawBody = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body

  let parsed: unknown

  try {
    parsed = JSON.parse(rawBody)
  } catch {
    throw new ClientValidationError(
      "La solicitud no tiene el formato esperado.",
    )
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new ClientValidationError(
      "La solicitud no tiene el formato esperado.",
    )
  }

  const payload = parsed as Record<string, unknown>
  const rfc = requireText(payload, "rfc").toUpperCase()

  if (!rfcPattern.test(rfc)) {
    throw new ClientValidationError("El RFC no tiene un formato valido.")
  }

  const taxRegime = requireText(payload, "tax_regime")

  if (!taxRegimePattern.test(taxRegime)) {
    throw new ClientValidationError(
      "El regimen fiscal debe tener tres digitos.",
    )
  }

  const postalCode = requireText(payload, "postal_code")

  if (!postalCodePattern.test(postalCode)) {
    throw new ClientValidationError(
      "El codigo postal debe tener cinco digitos.",
    )
  }

  const defaultCfdiUse = optionalText(payload, "default_cfdi_use").toUpperCase()

  if (defaultCfdiUse && !cfdiUseValues.has(defaultCfdiUse)) {
    throw new ClientValidationError(
      "El uso de CFDI no es una clave valida del catalogo del SAT (ej. G03).",
    )
  }

  const email = optionalText(payload, "email")

  if (email && !emailPattern.test(email)) {
    throw new ClientValidationError("El correo electronico no es valido.")
  }

  return {
    rfc,
    legal_name: requireText(payload, "legal_name"),
    tax_regime: taxRegime,
    postal_code: postalCode,
    default_cfdi_use: defaultCfdiUse,
    email,
    whatsapp_number: optionalText(payload, "whatsapp_number"),
  }
}

function requireClientId(event: ClientsEvent): string {
  const clientId = event.pathParameters?.id?.trim()

  // Un id que no es uuid nunca existe en BD; 404 sin tocar Postgres.
  if (!clientId || !uuidPattern.test(clientId)) {
    throw new ClientNotFoundError()
  }

  return clientId
}

async function requireOrganizationApiKey(userId: string): Promise<string> {
  const profile = await getDefaultFiscalProfile(userId)

  if (!profile?.facturapi_api_key_secret_arn) {
    throw new ClientConflictError(
      "Completa tu onboarding fiscal antes de administrar clientes.",
    )
  }

  return getOrganizationApiKey(profile.facturapi_api_key_secret_arn)
}

// Facturapi + BD no son una transaccion ACID unica: la fila se escribe PRIMERO
// dentro de una transaccion (ahi choca el UNIQUE parcial por RFC, antes de
// tocar Facturapi) y el commit solo ocurre tras validar con Facturapi. Si
// Facturapi rechaza, el ROLLBACK deja la BD exactamente como estaba.
async function createClient(
  userId: string,
  input: ClientSaveInput,
): Promise<Client> {
  const duplicate = await findActiveClientByRfc(userId, input.rfc)

  if (duplicate) {
    throw new ClientConflictError(duplicateRfcMessage)
  }

  const organizationApiKey = await requireOrganizationApiKey(userId)

  return withTransaction(async (transaction) => {
    const pending = await insertManualClient(userId, input, transaction)
    const facturapiCustomerId = await createFacturapiCustomer(
      organizationApiKey,
      input,
    )
    const validated = await markClientValidated(
      pending.id,
      userId,
      facturapiCustomerId,
      transaction,
    )

    if (!validated) {
      throw new Error("No se pudo guardar la validacion del cliente.")
    }

    return validated
  })
}

async function updateClient(
  userId: string,
  clientId: string,
  input: ClientSaveInput,
): Promise<Client> {
  const existing = await getActiveClient(clientId, userId)

  if (!existing) {
    throw new ClientNotFoundError()
  }

  if (input.rfc !== existing.rfc) {
    const duplicate = await findActiveClientByRfc(userId, input.rfc)

    if (duplicate) {
      throw new ClientConflictError(duplicateRfcMessage)
    }
  }

  const organizationApiKey = await requireOrganizationApiKey(userId)

  return withTransaction(async (transaction) => {
    const drafted = await updateClientDraft(clientId, userId, input, transaction)

    if (!drafted) {
      throw new ClientNotFoundError()
    }

    let facturapiCustomerId = existing.facturapi_customer_id

    if (facturapiCustomerId) {
      try {
        await updateFacturapiCustomer(
          organizationApiKey,
          facturapiCustomerId,
          input,
        )
      } catch (error) {
        // El customer pudo borrarse desde el dashboard de Facturapi (o el
        // sandbox se reinicio); se recrea en vez de dejar al cliente ineditable.
        if (
          error instanceof FacturapiRequestError &&
          error.statusCode === 404
        ) {
          facturapiCustomerId = null
        } else {
          throw error
        }
      }
    }

    if (!facturapiCustomerId) {
      facturapiCustomerId = await createFacturapiCustomer(
        organizationApiKey,
        input,
      )
    }

    const validated = await markClientValidated(
      clientId,
      userId,
      facturapiCustomerId,
      transaction,
    )

    if (!validated) {
      throw new ClientNotFoundError()
    }

    return validated
  })
}

export const handler = withAuth<ClientsEvent>(async (event) => {
  const method =
    event.requestContext?.http?.method?.toUpperCase() ?? ""
  const hasClientId = Boolean(event.pathParameters?.id)
  const userId = event.auth.user_id

  try {
    if (method === "GET" && !hasClientId) {
      const body: ClientsListResponse = {
        clients: await listActiveClients(userId),
      }

      return json(200, body)
    }

    if (method === "GET") {
      const client = await getActiveClient(requireClientId(event), userId)

      if (!client) {
        throw new ClientNotFoundError()
      }

      const body: ClientResponse = { client }

      return json(200, body)
    }

    if (method === "POST" && !hasClientId) {
      const body: ClientResponse = {
        client: await createClient(userId, parseClientSaveInput(event)),
      }

      return json(201, body)
    }

    if (method === "PUT" && hasClientId) {
      const body: ClientResponse = {
        client: await updateClient(
          userId,
          requireClientId(event),
          parseClientSaveInput(event),
        ),
      }

      return json(200, body)
    }

    if (method === "DELETE" && hasClientId) {
      const client = await softDeleteClient(requireClientId(event), userId)

      if (!client) {
        throw new ClientNotFoundError()
      }

      const body: ClientResponse = { client }

      return json(200, body)
    }

    return json(405, { error: "Metodo no permitido." })
  } catch (error) {
    console.error("Clients request failed.", {
      error_name: error instanceof Error ? error.name : "UnknownError",
      error_message:
        error instanceof Error ? error.message : "Unknown error",
      method,
    })

    const response = userError(error)

    return json(response.statusCode, {
      error: response.message,
    })
  }
})
