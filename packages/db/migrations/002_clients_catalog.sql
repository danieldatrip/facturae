-- 002_clients_catalog.sql
-- Dominio 2: Clients & Catalog (clients, catalog_items)

CREATE TYPE client_source AS ENUM ('manual', 'whatsapp', 'extraction', 'import');
CREATE TYPE validation_status AS ENUM ('pending', 'valid', 'invalid');
CREATE TYPE catalog_item_type AS ENUM ('product', 'service');

-- ---------------------------------------------------------------------------
-- clients  (receptores del emisor)
-- ---------------------------------------------------------------------------
CREATE TABLE clients (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid NOT NULL REFERENCES users (id),
  facturapi_customer_id text,
  rfc                   text NOT NULL,
  legal_name            text NOT NULL,
  tax_regime            text,
  postal_code           text,
  default_cfdi_use      text,
  email                 text,
  whatsapp_number       text,
  source                client_source NOT NULL DEFAULT 'manual',
  validation_status     validation_status NOT NULL DEFAULT 'pending',
  sat_validated_at      timestamptz,
  -- invoices_count es cache (contador derivable de invoices); fuente de verdad = invoices.
  invoices_count        integer NOT NULL DEFAULT 0,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  deleted_at            timestamptz
);

CREATE INDEX clients_user_id_idx ON clients (user_id);
-- Un emisor no duplica clientes activos por RFC.
CREATE UNIQUE INDEX clients_user_rfc_active_uniq
  ON clients (user_id, rfc) WHERE deleted_at IS NULL;

CREATE TRIGGER trg_clients_updated_at
  BEFORE UPDATE ON clients
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- catalog_items  (productos/servicios frecuentes del emisor)
-- ---------------------------------------------------------------------------
CREATE TABLE catalog_items (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid NOT NULL REFERENCES users (id),
  item_type            catalog_item_type NOT NULL DEFAULT 'product',
  description          text NOT NULL,
  sat_product_key      text,
  sat_unit_key         text,
  unit_price           numeric(12,2) NOT NULL DEFAULT 0,
  tax_rate             numeric(5,4) NOT NULL DEFAULT 0.16,
  tax_object           text,
  sat_key_validated_at timestamptz,
  -- times_used es cache (contador derivable de invoice_items).
  times_used           integer NOT NULL DEFAULT 0,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  deleted_at           timestamptz,
  CONSTRAINT catalog_items_unit_price_nonneg CHECK (unit_price >= 0)
);

CREATE INDEX catalog_items_user_id_idx ON catalog_items (user_id);

CREATE TRIGGER trg_catalog_items_updated_at
  BEFORE UPDATE ON catalog_items
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
