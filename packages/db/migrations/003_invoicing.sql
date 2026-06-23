-- 003_invoicing.sql
-- Dominio 3: Invoicing (invoices, invoice_items, invoice_recipients)
-- Nota: invoices.source_message_id referencia messages (creada en 005); la FK se agrega allí.

CREATE TYPE invoice_source_channel AS ENUM ('whatsapp', 'panel', 'api');
CREATE TYPE invoice_status AS ENUM (
  'draft', 'stamping', 'stamped', 'stamp_failed', 'delivery_failed', 'cancelled'
);
CREATE TYPE recipient_channel AS ENUM ('whatsapp', 'email');
CREATE TYPE recipient_status AS ENUM ('pending', 'sent', 'delivered', 'failed');

-- ---------------------------------------------------------------------------
-- invoices  (máquina de estados de timbrado; snapshots fiscales SÍ se guardan)
-- ---------------------------------------------------------------------------
CREATE TABLE invoices (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL REFERENCES users (id),
  user_fiscal_profile_id  uuid NOT NULL REFERENCES user_fiscal_profiles (id),
  client_id               uuid REFERENCES clients (id),
  source_message_id       uuid,   -- FK a messages se agrega en 005
  source_channel          invoice_source_channel NOT NULL DEFAULT 'panel',
  idempotency_key         text NOT NULL,
  facturapi_invoice_id    text,
  uuid_fiscal             text,
  series                  text,
  folio                   text,
  cfdi_use                text,
  subtotal                numeric(12,2),
  tax_total               numeric(12,2),
  total                   numeric(12,2),
  currency                text NOT NULL DEFAULT 'MXN',
  status                  invoice_status NOT NULL DEFAULT 'draft',
  payment_method          text,
  payment_form            text,
  pdf_s3_reference        text,
  xml_s3_reference        text,
  stamping_attempts       integer NOT NULL DEFAULT 0,
  last_error_code         text,
  last_error_message      text,
  last_error_at           timestamptz,
  stamped_at              timestamptz,
  cancelled_at            timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  deleted_at              timestamptz
);

CREATE INDEX invoices_user_id_idx ON invoices (user_id);
CREATE INDEX invoices_client_id_idx ON invoices (client_id);
CREATE INDEX invoices_status_idx ON invoices (status);
-- idempotency key interna de timbrado/consumo de crédito.
CREATE UNIQUE INDEX invoices_idempotency_key_uniq ON invoices (idempotency_key);
-- Folio por perfil fiscal (cuando hay serie/folio asignados).
CREATE UNIQUE INDEX invoices_profile_series_folio_active_uniq
  ON invoices (user_fiscal_profile_id, series, folio)
  WHERE deleted_at IS NULL AND series IS NOT NULL AND folio IS NOT NULL;

CREATE TRIGGER trg_invoices_updated_at
  BEFORE UPDATE ON invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- invoice_items  (snapshot de conceptos timbrados)
-- ---------------------------------------------------------------------------
CREATE TABLE invoice_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id       uuid NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  catalog_item_id  uuid REFERENCES catalog_items (id),
  description      text NOT NULL,
  sat_product_key  text,
  sat_unit_key     text,
  quantity         numeric(12,4) NOT NULL,
  unit_price       numeric(12,2) NOT NULL,
  tax_rate         numeric(5,4) NOT NULL DEFAULT 0.16,
  tax_object       text,
  subtotal         numeric(12,2) NOT NULL,
  tax_amount       numeric(12,2) NOT NULL,
  total            numeric(12,2) NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoice_items_quantity_positive CHECK (quantity > 0),
  CONSTRAINT invoice_items_unit_price_nonneg CHECK (unit_price >= 0)
);

CREATE INDEX invoice_items_invoice_id_idx ON invoice_items (invoice_id);

CREATE TRIGGER trg_invoice_items_updated_at
  BEFORE UPDATE ON invoice_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- invoice_recipients  (entrega del CFDI por canal)
-- ---------------------------------------------------------------------------
CREATE TABLE invoice_recipients (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id           uuid NOT NULL REFERENCES invoices (id) ON DELETE CASCADE,
  channel              recipient_channel NOT NULL,
  destination          text NOT NULL,
  external_message_id  text,
  sent_at              timestamptz,
  delivered_at         timestamptz,
  status               recipient_status NOT NULL DEFAULT 'pending',
  last_error_message   text,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX invoice_recipients_invoice_id_idx ON invoice_recipients (invoice_id);

CREATE TRIGGER trg_invoice_recipients_updated_at
  BEFORE UPDATE ON invoice_recipients
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
