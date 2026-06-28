-- 005_conversation.sql
-- Dominio 5: Conversation & Memory (whatsapp_sessions, messages, user_memory)
-- Cierra la FK diferida invoices.source_message_id -> messages.
-- Nota: messages.webhook_event_id referencia webhook_events (creada en 006); la FK se agrega allí.

CREATE TYPE message_role AS ENUM ('user', 'assistant', 'system');

-- ---------------------------------------------------------------------------
-- whatsapp_sessions  (estado conversacional por número)
-- ---------------------------------------------------------------------------
CREATE TABLE whatsapp_sessions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid REFERENCES users (id),       -- nullable: números desconocidos
  phone_number        text NOT NULL,
  current_state       text,
  pending_invoice_id  uuid REFERENCES invoices (id),
  context_data        jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_message_at     timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX whatsapp_sessions_user_id_idx ON whatsapp_sessions (user_id);
CREATE INDEX whatsapp_sessions_phone_number_idx ON whatsapp_sessions (phone_number);

CREATE TRIGGER trg_whatsapp_sessions_updated_at
  BEFORE UPDATE ON whatsapp_sessions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- messages  (historial de conversación)
-- ---------------------------------------------------------------------------
CREATE TABLE messages (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whatsapp_session_id uuid NOT NULL REFERENCES whatsapp_sessions (id),
  webhook_event_id    uuid,   -- FK a webhook_events se agrega en 006
  user_id             uuid REFERENCES users (id),       -- nullable: números desconocidos
  role                message_role NOT NULL,
  content             text,
  media_s3_reference  text,
  media_type          text,
  whatsapp_message_id text,
  archived            boolean NOT NULL DEFAULT false,
  processed_at        timestamptz,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX messages_session_id_idx ON messages (whatsapp_session_id);
CREATE INDEX messages_user_id_idx ON messages (user_id);
-- Id de mensaje de WhatsApp único cuando existe (idempotencia de entrada).
CREATE UNIQUE INDEX messages_whatsapp_message_id_uniq
  ON messages (whatsapp_message_id) WHERE whatsapp_message_id IS NOT NULL;

CREATE TRIGGER trg_messages_updated_at
  BEFORE UPDATE ON messages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- FK diferida desde 003: una factura puede nacer de un mensaje de WhatsApp.
ALTER TABLE invoices
  ADD CONSTRAINT invoices_source_message_id_fkey
  FOREIGN KEY (source_message_id) REFERENCES messages (id);

-- ---------------------------------------------------------------------------
-- user_memory  (una memoria viva por usuario)
-- ---------------------------------------------------------------------------
CREATE TABLE user_memory (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users (id),
  summary_md         text,
  known_clients      jsonb NOT NULL DEFAULT '[]'::jsonb,
  frequent_products  jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_recap_at      timestamptz,
  messages_processed integer NOT NULL DEFAULT 0,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX user_memory_user_id_uniq ON user_memory (user_id);

CREATE TRIGGER trg_user_memory_updated_at
  BEFORE UPDATE ON user_memory
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
