import type {
  AiProvider,
  ConstanciaExtraction,
  FiscalExtractionResult,
} from "shared/types"

import { query } from "./db"

const extractionColumns = `
  id,
  user_id,
  target_type,
  user_fiscal_profile_id,
  client_id,
  source_file_s3_reference,
  source_file_expires_at,
  extraction_status,
  extracted_data,
  schema_version,
  confidence_score,
  required_manual_correction,
  ai_provider,
  ai_model,
  extraction_cost,
  last_error_message,
  created_at,
  updated_at
`

export async function createFiscalProfileExtraction(
  userId: string,
  sourceFileS3Reference: string,
  sourceFileExpiresAt: Date,
): Promise<ConstanciaExtraction> {
  const result = await query<ConstanciaExtraction>(
    `
      INSERT INTO constancia_extractions (
        user_id,
        target_type,
        source_file_s3_reference,
        source_file_expires_at,
        extraction_status
      )
      VALUES ($1, 'fiscal_profile', $2, $3, 'processing')
      RETURNING ${extractionColumns}
    `,
    [userId, sourceFileS3Reference, sourceFileExpiresAt],
  )

  const extraction = result.rows[0]

  if (!extraction) {
    throw new Error("No se pudo crear la extraccion fiscal.")
  }

  return extraction
}

export async function getFiscalProfileExtraction(
  extractionId: string,
  userId: string,
): Promise<ConstanciaExtraction | null> {
  const result = await query<ConstanciaExtraction>(
    `
      SELECT ${extractionColumns}
      FROM constancia_extractions
      WHERE id = $1
        AND user_id = $2
        AND target_type = 'fiscal_profile'
    `,
    [extractionId, userId],
  )

  return result.rows[0] ?? null
}

export async function completeFiscalProfileExtraction(
  extractionId: string,
  userId: string,
  data: FiscalExtractionResult,
  provider: AiProvider,
  model: string,
  cost: string | null,
): Promise<ConstanciaExtraction | null> {
  const result = await query<ConstanciaExtraction>(
    `
      UPDATE constancia_extractions
      SET
        extraction_status = 'completed',
        extracted_data = $3::jsonb,
        schema_version = 'fiscal-onboarding-v1',
        confidence_score = $4,
        required_manual_correction = $5,
        ai_provider = $6,
        ai_model = $7,
        extraction_cost = $8,
        last_error_message = NULL
      WHERE id = $1
        AND user_id = $2
        AND target_type = 'fiscal_profile'
      RETURNING ${extractionColumns}
    `,
    [
      extractionId,
      userId,
      JSON.stringify(data),
      data.confidence_score,
      data.missing_fields.length > 0,
      provider,
      model,
      cost,
    ],
  )

  return result.rows[0] ?? null
}

export async function failFiscalProfileExtraction(
  extractionId: string,
  userId: string,
  errorMessage: string,
): Promise<ConstanciaExtraction | null> {
  const result = await query<ConstanciaExtraction>(
    `
      UPDATE constancia_extractions
      SET
        extraction_status = 'failed',
        last_error_message = $3
      WHERE id = $1
        AND user_id = $2
        AND target_type = 'fiscal_profile'
      RETURNING ${extractionColumns}
    `,
    [extractionId, userId, errorMessage],
  )

  return result.rows[0] ?? null
}

export async function attachFiscalProfileToExtraction(
  extractionId: string,
  userId: string,
  userFiscalProfileId: string,
): Promise<ConstanciaExtraction | null> {
  const result = await query<ConstanciaExtraction>(
    `
      UPDATE constancia_extractions
      SET user_fiscal_profile_id = $3
      WHERE id = $1
        AND user_id = $2
        AND target_type = 'fiscal_profile'
        AND EXISTS (
          SELECT 1
          FROM user_fiscal_profiles
          WHERE id = $3
            AND user_id = $2
            AND deleted_at IS NULL
        )
      RETURNING ${extractionColumns}
    `,
    [extractionId, userId, userFiscalProfileId],
  )

  return result.rows[0] ?? null
}