import type {
  FacturapiMode,
  FiscalProfileDraft,
  UserFiscalProfile,
} from "shared/types"

import { query } from "./db"

const fiscalProfileColumns = `
  id,
  user_id,
  rfc,
  legal_name,
  tax_regime,
  postal_code,
  is_default,
  facturapi_organization_id,
  facturapi_api_key_secret_arn,
  facturapi_mode,
  created_at,
  updated_at,
  deleted_at
`

export async function getDefaultFiscalProfile(
  userId: string,
): Promise<UserFiscalProfile | null> {
  const result = await query<UserFiscalProfile>(
    `
      SELECT ${fiscalProfileColumns}
      FROM user_fiscal_profiles
      WHERE user_id = $1
        AND is_default = true
        AND deleted_at IS NULL
    `,
    [userId],
  )

  return result.rows[0] ?? null
}

export async function getActiveFiscalProfileByRfc(
  rfc: string,
): Promise<UserFiscalProfile | null> {
  const result = await query<UserFiscalProfile>(
    `
      SELECT ${fiscalProfileColumns}
      FROM user_fiscal_profiles
      WHERE upper(rfc) = upper($1)
        AND deleted_at IS NULL
      LIMIT 1
    `,
    [rfc],
  )

  return result.rows[0] ?? null
}

export async function upsertDefaultFiscalProfile(
  userId: string,
  draft: FiscalProfileDraft,
  mode: FacturapiMode = "test",
): Promise<UserFiscalProfile> {
  const result = await query<UserFiscalProfile>(
    `
      INSERT INTO user_fiscal_profiles (
        user_id,
        rfc,
        legal_name,
        tax_regime,
        postal_code,
        is_default,
        facturapi_mode
      )
      VALUES ($1, $2, $3, $4, $5, true, $6)
      ON CONFLICT (user_id)
      WHERE is_default = true AND deleted_at IS NULL
      DO UPDATE SET
        rfc = EXCLUDED.rfc,
        legal_name = EXCLUDED.legal_name,
        tax_regime = EXCLUDED.tax_regime,
        postal_code = EXCLUDED.postal_code,
        facturapi_mode = EXCLUDED.facturapi_mode
      RETURNING ${fiscalProfileColumns}
    `,
    [
      userId,
      draft.rfc,
      draft.legal_name,
      draft.tax_regime,
      draft.postal_code,
      mode,
    ],
  )

  const profile = result.rows[0]

  if (!profile) {
    throw new Error("No se pudo crear o actualizar el perfil fiscal.")
  }

  return profile
}

export async function saveFacturapiOrganization(
  profileId: string,
  userId: string,
  organizationId: string,
  mode: FacturapiMode,
): Promise<UserFiscalProfile | null> {
  const result = await query<UserFiscalProfile>(
    `
      UPDATE user_fiscal_profiles
      SET
        facturapi_organization_id = $3,
        facturapi_mode = $4
      WHERE id = $1
        AND user_id = $2
        AND deleted_at IS NULL
      RETURNING ${fiscalProfileColumns}
    `,
    [profileId, userId, organizationId, mode],
  )

  return result.rows[0] ?? null
}

export async function saveFacturapiConfiguration(
  profileId: string,
  userId: string,
  organizationId: string,
  apiKeySecretArn: string,
  mode: FacturapiMode,
): Promise<UserFiscalProfile | null> {
  const result = await query<UserFiscalProfile>(
    `
      UPDATE user_fiscal_profiles
      SET
        facturapi_organization_id = $3,
        facturapi_api_key_secret_arn = $4,
        facturapi_mode = $5
      WHERE id = $1
        AND user_id = $2
        AND deleted_at IS NULL
      RETURNING ${fiscalProfileColumns}
    `,
    [profileId, userId, organizationId, apiKeySecretArn, mode],
  )

  return result.rows[0] ?? null
}

export async function markOnboardingCompleted(userId: string): Promise<void> {
  const result = await query<{ id: string }>(
    `
      UPDATE users
      SET onboarding_completed = true
      WHERE id = $1
        AND deleted_at IS NULL
      RETURNING id
    `,
    [userId],
  )

  if (!result.rows[0]) {
    throw new Error("No se pudo completar el onboarding del usuario.")
  }
}