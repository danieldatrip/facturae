import type { PoolClient, QueryResult, QueryResultRow } from "pg"

import type { Client, ClientSaveInput } from "shared/types"

import { query } from "./db"

const clientColumns = `
  id,
  user_id,
  facturapi_customer_id,
  rfc,
  legal_name,
  tax_regime,
  postal_code,
  default_cfdi_use,
  email,
  whatsapp_number,
  source,
  validation_status,
  sat_validated_at,
  invoices_count,
  created_at,
  updated_at,
  deleted_at
`

// Las escrituras aceptan un PoolClient para correr dentro de withTransaction:
// la fila se escribe primero (absorbe el UNIQUE parcial por RFC antes de tocar
// Facturapi) y solo se confirma si la validacion con Facturapi tuvo exito.
function runQuery<T extends QueryResultRow>(
  executor: PoolClient | undefined,
  text: string,
  params: unknown[],
): Promise<QueryResult<T>> {
  return executor ? executor.query<T>(text, params) : query<T>(text, params)
}

function nullableText(value: string): string | null {
  const text = value.trim()

  return text || null
}

export async function listActiveClients(userId: string): Promise<Client[]> {
  const result = await query<Client>(
    `
      SELECT ${clientColumns}
      FROM clients
      WHERE user_id = $1
        AND deleted_at IS NULL
      ORDER BY legal_name ASC, created_at ASC
    `,
    [userId],
  )

  return result.rows
}

export async function getActiveClient(
  clientId: string,
  userId: string,
): Promise<Client | null> {
  const result = await query<Client>(
    `
      SELECT ${clientColumns}
      FROM clients
      WHERE id = $1
        AND user_id = $2
        AND deleted_at IS NULL
    `,
    [clientId, userId],
  )

  return result.rows[0] ?? null
}

export async function findActiveClientByRfc(
  userId: string,
  rfc: string,
): Promise<Client | null> {
  const result = await query<Client>(
    `
      SELECT ${clientColumns}
      FROM clients
      WHERE user_id = $1
        AND rfc = $2
        AND deleted_at IS NULL
    `,
    [userId, rfc],
  )

  return result.rows[0] ?? null
}

export async function insertManualClient(
  userId: string,
  draft: ClientSaveInput,
  executor?: PoolClient,
): Promise<Client> {
  const result = await runQuery<Client>(
    executor,
    `
      INSERT INTO clients (
        user_id,
        rfc,
        legal_name,
        tax_regime,
        postal_code,
        default_cfdi_use,
        email,
        whatsapp_number,
        source,
        validation_status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'manual', 'pending')
      RETURNING ${clientColumns}
    `,
    [
      userId,
      draft.rfc,
      draft.legal_name,
      draft.tax_regime,
      draft.postal_code,
      nullableText(draft.default_cfdi_use),
      nullableText(draft.email),
      nullableText(draft.whatsapp_number),
    ],
  )

  const client = result.rows[0]

  if (!client) {
    throw new Error("No se pudo guardar el cliente.")
  }

  return client
}

export async function updateClientDraft(
  clientId: string,
  userId: string,
  draft: ClientSaveInput,
  executor?: PoolClient,
): Promise<Client | null> {
  const result = await runQuery<Client>(
    executor,
    `
      UPDATE clients
      SET
        rfc = $3,
        legal_name = $4,
        tax_regime = $5,
        postal_code = $6,
        default_cfdi_use = $7,
        email = $8,
        whatsapp_number = $9,
        validation_status = 'pending'
      WHERE id = $1
        AND user_id = $2
        AND deleted_at IS NULL
      RETURNING ${clientColumns}
    `,
    [
      clientId,
      userId,
      draft.rfc,
      draft.legal_name,
      draft.tax_regime,
      draft.postal_code,
      nullableText(draft.default_cfdi_use),
      nullableText(draft.email),
      nullableText(draft.whatsapp_number),
    ],
  )

  return result.rows[0] ?? null
}

export async function markClientValidated(
  clientId: string,
  userId: string,
  facturapiCustomerId: string,
  executor?: PoolClient,
): Promise<Client | null> {
  const result = await runQuery<Client>(
    executor,
    `
      UPDATE clients
      SET
        facturapi_customer_id = $3,
        validation_status = 'valid',
        sat_validated_at = now()
      WHERE id = $1
        AND user_id = $2
        AND deleted_at IS NULL
      RETURNING ${clientColumns}
    `,
    [clientId, userId, facturapiCustomerId],
  )

  return result.rows[0] ?? null
}

export async function softDeleteClient(
  clientId: string,
  userId: string,
): Promise<Client | null> {
  const result = await query<Client>(
    `
      UPDATE clients
      SET deleted_at = now()
      WHERE id = $1
        AND user_id = $2
        AND deleted_at IS NULL
      RETURNING ${clientColumns}
    `,
    [clientId, userId],
  )

  return result.rows[0] ?? null
}
