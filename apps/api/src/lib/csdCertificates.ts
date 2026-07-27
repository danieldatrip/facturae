import type { UserCsdCertificate } from "shared/types"

import { query } from "./db"

const csdCertificateColumns = `
  id,
  user_fiscal_profile_id,
  provider,
  certificate_serial,
  certificate_sha256,
  certificate_expires_at,
  uploaded_to_provider_at,
  status,
  created_at,
  updated_at,
  deleted_at
`

export type ActiveCsdCertificateOwner = UserCsdCertificate & {
  owner_user_id: string
}

export async function getLatestCsdCertificate(
  userFiscalProfileId: string,
  userId: string,
): Promise<UserCsdCertificate | null> {
  const result = await query<UserCsdCertificate>(
    `
      SELECT ${csdCertificateColumns}
      FROM user_csd_certificates AS certificate
      WHERE certificate.user_fiscal_profile_id = $1
        AND certificate.deleted_at IS NULL
        AND EXISTS (
          SELECT 1
          FROM user_fiscal_profiles AS profile
          WHERE profile.id = certificate.user_fiscal_profile_id
            AND profile.user_id = $2
            AND profile.deleted_at IS NULL
        )
      ORDER BY
        certificate.uploaded_to_provider_at DESC NULLS LAST,
        certificate.created_at DESC
      LIMIT 1
    `,
    [userFiscalProfileId, userId],
  )

  return result.rows[0] ?? null
}

export async function getActiveCsdCertificateBySha256(
  certificateSha256: string,
): Promise<ActiveCsdCertificateOwner | null> {
  const result = await query<ActiveCsdCertificateOwner>(
    `
      SELECT
        certificate.id,
        certificate.user_fiscal_profile_id,
        certificate.provider,
        certificate.certificate_serial,
        certificate.certificate_sha256,
        certificate.certificate_expires_at,
        certificate.uploaded_to_provider_at,
        certificate.status,
        certificate.created_at,
        certificate.updated_at,
        certificate.deleted_at,
        profile.user_id AS owner_user_id
      FROM user_csd_certificates AS certificate
      INNER JOIN user_fiscal_profiles AS profile
        ON profile.id = certificate.user_fiscal_profile_id
      WHERE certificate.certificate_sha256 = $1
        AND certificate.deleted_at IS NULL
        AND profile.deleted_at IS NULL
      LIMIT 1
    `,
    [certificateSha256],
  )

  return result.rows[0] ?? null
}

export async function recordActiveFacturapiCsdCertificate(
  userFiscalProfileId: string,
  userId: string,
  certificateSerial: string | null,
  certificateSha256: string,
  certificateExpiresAt: Date | null,
): Promise<UserCsdCertificate> {
  const result = await query<UserCsdCertificate>(
    `
      INSERT INTO user_csd_certificates (
        user_fiscal_profile_id,
        provider,
        certificate_serial,
        certificate_sha256,
        certificate_expires_at,
        uploaded_to_provider_at,
        status
      )
      SELECT
        id,
        'facturapi',
        $3,
        $4,
        $5,
        clock_timestamp(),
        'active'
      FROM user_fiscal_profiles
      WHERE id = $1
        AND user_id = $2
        AND deleted_at IS NULL
      RETURNING ${csdCertificateColumns}
    `,
    [
      userFiscalProfileId,
      userId,
      certificateSerial,
      certificateSha256,
      certificateExpiresAt,
    ],
  )

  const certificate = result.rows[0]

  if (!certificate) {
    throw new Error("No se pudo guardar la metadata del certificado.")
  }

  return certificate
}