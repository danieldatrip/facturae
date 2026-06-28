-- 001_identity.sql
-- Dominio 1: Identity & Account (users, user_fiscal_profiles, user_csd_certificates)
-- Incluye fundación común: extensiones + función/trigger de updated_at reutilizable.

-- ---------------------------------------------------------------------------
-- Fundación común
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;        -- gen_random_uuid()

-- Trigger genérico para mantener updated_at en cada UPDATE.
-- Usa clock_timestamp() (tiempo real del statement), no now() (tiempo de la
-- transacción), para que updated_at refleje el momento exacto de la modificación.
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = clock_timestamp();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- Enums del dominio
-- ---------------------------------------------------------------------------
CREATE TYPE user_status AS ENUM ('active', 'suspended', 'inactive');
CREATE TYPE facturapi_mode AS ENUM ('test', 'live');
CREATE TYPE csd_provider AS ENUM ('facturapi');
CREATE TYPE csd_status AS ENUM ('pending', 'uploaded', 'active', 'expired', 'revoked', 'failed');

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clerk_user_id        text NOT NULL,
  stripe_customer_id   text,
  phone_number         text,
  email                text,
  full_name            text,
  status               user_status NOT NULL DEFAULT 'active',
  onboarding_completed boolean NOT NULL DEFAULT false,
  preferred_language   text NOT NULL DEFAULT 'es',
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  deleted_at           timestamptz
);

-- Identidad externa y teléfono únicos entre usuarios activos (permite re-alta tras soft delete).
CREATE UNIQUE INDEX users_clerk_user_id_active_uniq
  ON users (clerk_user_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX users_phone_number_active_uniq
  ON users (phone_number) WHERE deleted_at IS NULL AND phone_number IS NOT NULL;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- user_fiscal_profiles
-- ---------------------------------------------------------------------------
CREATE TABLE user_fiscal_profiles (
  id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                       uuid NOT NULL REFERENCES users (id),
  rfc                           text NOT NULL,
  legal_name                    text NOT NULL,
  tax_regime                    text NOT NULL,
  postal_code                   text NOT NULL,
  is_default                    boolean NOT NULL DEFAULT false,
  facturapi_organization_id     text,
  facturapi_api_key_secret_arn  text,
  facturapi_mode                facturapi_mode NOT NULL DEFAULT 'test',
  created_at                    timestamptz NOT NULL DEFAULT now(),
  updated_at                    timestamptz NOT NULL DEFAULT now(),
  deleted_at                    timestamptz
);

CREATE INDEX user_fiscal_profiles_user_id_idx ON user_fiscal_profiles (user_id);
-- Un único perfil default activo por usuario.
CREATE UNIQUE INDEX user_fiscal_profiles_one_default_uniq
  ON user_fiscal_profiles (user_id)
  WHERE is_default = true AND deleted_at IS NULL;
-- No duplicar el mismo RFC activo en el mismo usuario.
CREATE UNIQUE INDEX user_fiscal_profiles_user_rfc_active_uniq
  ON user_fiscal_profiles (user_id, rfc) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_user_fiscal_profiles_updated_at
  BEFORE UPDATE ON user_fiscal_profiles
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- user_csd_certificates  (solo metadata; el CSD no se conserva)
-- ---------------------------------------------------------------------------
CREATE TABLE user_csd_certificates (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_fiscal_profile_id    uuid NOT NULL REFERENCES user_fiscal_profiles (id),
  provider                  csd_provider NOT NULL DEFAULT 'facturapi',
  certificate_serial        text,
  certificate_expires_at    timestamptz,
  uploaded_to_provider_at   timestamptz,
  status                    csd_status NOT NULL DEFAULT 'pending',
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  deleted_at                timestamptz
);

CREATE INDEX user_csd_certificates_profile_idx
  ON user_csd_certificates (user_fiscal_profile_id);

CREATE TRIGGER trg_user_csd_certificates_updated_at
  BEFORE UPDATE ON user_csd_certificates
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
