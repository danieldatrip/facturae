-- 006_ops_audit.sql
-- Dominio 6: Operations & Audit (reminders, constancia_extractions, audit_logs, webhook_events)
-- Cierra la FK diferida messages.webhook_event_id -> webhook_events.

CREATE TYPE reminder_type AS ENUM ('memory_recap', 'invoice_followup', 'custom');
CREATE TYPE reminder_status AS ENUM ('pending', 'sent', 'cancelled', 'failed');
CREATE TYPE extraction_target_type AS ENUM ('fiscal_profile', 'client');
CREATE TYPE extraction_status AS ENUM ('pending', 'processing', 'completed', 'failed');
CREATE TYPE ai_provider AS ENUM ('gemini', 'anthropic', 'openai');
CREATE TYPE webhook_source AS ENUM ('whatsapp', 'stripe', 'facturapi');
CREATE TYPE webhook_processing_status AS ENUM ('pending', 'processing', 'processed', 'failed', 'ignored');

-- ---------------------------------------------------------------------------
-- reminders
-- ---------------------------------------------------------------------------
CREATE TABLE reminders (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users (id),
  type                reminder_type NOT NULL,
  related_invoice_id  uuid REFERENCES invoices (id),
  scheduled_for       timestamptz NOT NULL,
  status              reminder_status NOT NULL DEFAULT 'pending',
  sent_at             timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX reminders_user_id_idx ON reminders (user_id);
-- Barrido del cron: pendientes por fecha.
CREATE INDEX reminders_due_idx ON reminders (scheduled_for) WHERE status = 'pending';

CREATE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON reminders
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- constancia_extractions  (OCR/IA de CSF; target fiscal_profile o client)
-- ---------------------------------------------------------------------------
CREATE TABLE constancia_extractions (
  id                         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                    uuid NOT NULL REFERENCES users (id),
  target_type                extraction_target_type NOT NULL,
  user_fiscal_profile_id     uuid REFERENCES user_fiscal_profiles (id),
  client_id                  uuid REFERENCES clients (id),
  source_file_s3_reference   text,
  source_file_expires_at     timestamptz,
  extraction_status          extraction_status NOT NULL DEFAULT 'pending',
  extracted_data             jsonb,
  schema_version             text,
  confidence_score           numeric(5,4),
  required_manual_correction boolean NOT NULL DEFAULT false,
  ai_provider                ai_provider,
  ai_model                   text,
  extraction_cost            numeric(12,6),
  last_error_message         text,
  created_at                 timestamptz NOT NULL DEFAULT now(),
  updated_at                 timestamptz NOT NULL DEFAULT now(),
  -- target_type y su FK son excluyentes y obligatorios entre sí.
  CONSTRAINT constancia_extractions_target_match CHECK (
    (target_type = 'fiscal_profile' AND user_fiscal_profile_id IS NOT NULL AND client_id IS NULL)
    OR
    (target_type = 'client' AND client_id IS NOT NULL AND user_fiscal_profile_id IS NULL)
  )
);

CREATE INDEX constancia_extractions_user_id_idx ON constancia_extractions (user_id);

CREATE TRIGGER trg_constancia_extractions_updated_at
  BEFORE UPDATE ON constancia_extractions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- audit_logs
-- ---------------------------------------------------------------------------
CREATE TABLE audit_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid REFERENCES users (id),
  action        text NOT NULL,
  resource_type text,
  resource_id   uuid,
  ip_address    text,
  user_agent    text,
  metadata      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_logs_user_id_idx ON audit_logs (user_id);
CREATE INDEX audit_logs_resource_idx ON audit_logs (resource_type, resource_id);

CREATE TRIGGER trg_audit_logs_updated_at
  BEFORE UPDATE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- webhook_events  (zona de aterrizaje cruda; sin FK propia)
-- ---------------------------------------------------------------------------
CREATE TABLE webhook_events (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source              webhook_source NOT NULL,
  external_event_id   text NOT NULL,
  event_type          text,
  payload             jsonb NOT NULL DEFAULT '{}'::jsonb,
  signature_validated boolean NOT NULL DEFAULT false,
  processing_status   webhook_processing_status NOT NULL DEFAULT 'pending',
  processing_attempts integer NOT NULL DEFAULT 0,
  last_error_code     text,
  last_error_message  text,
  processed_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Idempotencia por proveedor: mismo external_event_id permitido en fuentes distintas.
CREATE UNIQUE INDEX webhook_events_source_external_id_uniq
  ON webhook_events (source, external_event_id);

CREATE TRIGGER trg_webhook_events_updated_at
  BEFORE UPDATE ON webhook_events
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- FK diferida desde 005: trazabilidad mensaje -> evento crudo.
ALTER TABLE messages
  ADD CONSTRAINT messages_webhook_event_id_fkey
  FOREIGN KEY (webhook_event_id) REFERENCES webhook_events (id);
