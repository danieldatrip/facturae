-- 008_emitter_ownership.sql
-- Phase 01: un emisor activo es el único propietario de su RFC y CSD.

ALTER TABLE user_csd_certificates
  ADD COLUMN certificate_sha256 text;

ALTER TABLE user_csd_certificates
  ADD CONSTRAINT user_csd_certificates_sha256_format
  CHECK (
    certificate_sha256 IS NULL
    OR certificate_sha256 ~ '^[a-f0-9]{64}$'
  );

CREATE UNIQUE INDEX user_fiscal_profiles_rfc_active_uniq
  ON user_fiscal_profiles (upper(rfc))
  WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX user_csd_certificates_sha256_active_uniq
  ON user_csd_certificates (certificate_sha256)
  WHERE deleted_at IS NULL
    AND certificate_sha256 IS NOT NULL;