-- 004_billing.sql
-- Dominio 4: Monetization (plans, subscriptions, payments, credit_packages, credit_transactions)
-- El ledger credit_transactions es la fuente de verdad; credit_packages.credits_remaining es cache.

CREATE TYPE plan_type AS ENUM ('subscription', 'package');
CREATE TYPE billing_interval AS ENUM ('month', 'year', 'one_time');
CREATE TYPE subscription_status AS ENUM (
  'trialing', 'active', 'past_due', 'incomplete', 'unpaid', 'cancelled'
);
CREATE TYPE credit_package_source AS ENUM ('subscription', 'purchase', 'bonus', 'adjustment');
CREATE TYPE credit_transaction_type AS ENUM ('grant', 'consume', 'refund', 'expire', 'adjustment');
CREATE TYPE payment_method_type AS ENUM ('card', 'oxxo', 'spei', 'other');
CREATE TYPE payment_status AS ENUM ('pending', 'succeeded', 'failed', 'refunded');

-- ---------------------------------------------------------------------------
-- plans  (catálogo de planes/paquetes)
-- ---------------------------------------------------------------------------
CREATE TABLE plans (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code                text NOT NULL,
  name                text NOT NULL,
  type                plan_type NOT NULL,
  billing_interval    billing_interval,
  stripe_price_id     text,
  price               numeric(12,2) NOT NULL DEFAULT 0,
  currency            text NOT NULL DEFAULT 'MXN',
  invoice_count       integer,
  credits_expire_days integer,
  features            jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX plans_code_uniq ON plans (code);

CREATE TRIGGER trg_plans_updated_at
  BEFORE UPDATE ON plans
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- subscriptions
-- ---------------------------------------------------------------------------
CREATE TABLE subscriptions (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                 uuid NOT NULL REFERENCES users (id),
  plan_id                 uuid NOT NULL REFERENCES plans (id),
  stripe_subscription_id  text,
  stripe_customer_id      text,
  status                  subscription_status NOT NULL DEFAULT 'incomplete',
  current_period_start    timestamptz,
  current_period_end      timestamptz,
  cancel_at_period_end    boolean NOT NULL DEFAULT false,
  cancelled_at            timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX subscriptions_user_id_idx ON subscriptions (user_id);
CREATE INDEX subscriptions_plan_id_idx ON subscriptions (plan_id);
CREATE UNIQUE INDEX subscriptions_stripe_subscription_id_uniq
  ON subscriptions (stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

CREATE TRIGGER trg_subscriptions_updated_at
  BEFORE UPDATE ON subscriptions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- payments
-- ---------------------------------------------------------------------------
CREATE TABLE payments (
  id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                     uuid NOT NULL REFERENCES users (id),
  stripe_checkout_session_id  text,
  stripe_payment_intent_id    text,
  amount                      numeric(12,2) NOT NULL DEFAULT 0,
  currency                    text NOT NULL DEFAULT 'MXN',
  payment_method_type         payment_method_type,
  status                      payment_status NOT NULL DEFAULT 'pending',
  concept                     text,
  paid_at                     timestamptz,
  created_at                  timestamptz NOT NULL DEFAULT now(),
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payments_amount_nonneg CHECK (amount >= 0)
);

CREATE INDEX payments_user_id_idx ON payments (user_id);
CREATE UNIQUE INDEX payments_stripe_checkout_session_id_uniq
  ON payments (stripe_checkout_session_id) WHERE stripe_checkout_session_id IS NOT NULL;
CREATE UNIQUE INDEX payments_stripe_payment_intent_id_uniq
  ON payments (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- credit_packages  (buckets de crédito; credits_remaining es cache transaccional)
-- ---------------------------------------------------------------------------
CREATE TABLE credit_packages (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users (id),
  plan_id           uuid REFERENCES plans (id),
  payment_id        uuid REFERENCES payments (id),
  subscription_id   uuid REFERENCES subscriptions (id),
  source            credit_package_source NOT NULL,
  credits_granted   integer NOT NULL,
  credits_remaining integer NOT NULL,
  expires_at        timestamptz,
  purchased_at      timestamptz NOT NULL DEFAULT now(),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT credit_packages_remaining_nonneg CHECK (credits_remaining >= 0),
  CONSTRAINT credit_packages_remaining_lte_granted CHECK (credits_remaining <= credits_granted)
);

CREATE INDEX credit_packages_user_id_idx ON credit_packages (user_id);
-- Buckets vigentes con saldo, ordenados para consumo FIFO por expiración.
CREATE INDEX credit_packages_active_buckets_idx
  ON credit_packages (user_id, expires_at)
  WHERE credits_remaining > 0;

CREATE TRIGGER trg_credit_packages_updated_at
  BEFORE UPDATE ON credit_packages
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- credit_transactions  (ledger: fuente de verdad del balance)
-- ---------------------------------------------------------------------------
CREATE TABLE credit_transactions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users (id),
  credit_package_id  uuid REFERENCES credit_packages (id),
  invoice_id         uuid REFERENCES invoices (id),
  payment_id         uuid REFERENCES payments (id),
  idempotency_key    text NOT NULL,
  type               credit_transaction_type NOT NULL,
  amount             integer NOT NULL,
  balance_after      integer,
  metadata           jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX credit_transactions_user_id_idx ON credit_transactions (user_id);
CREATE INDEX credit_transactions_package_id_idx ON credit_transactions (credit_package_id);
-- Evita doble consumo/depósito.
CREATE UNIQUE INDEX credit_transactions_idempotency_key_uniq
  ON credit_transactions (idempotency_key);
-- Un solo consumo/reembolso por factura.
CREATE UNIQUE INDEX credit_transactions_invoice_type_uniq
  ON credit_transactions (invoice_id, type)
  WHERE invoice_id IS NOT NULL AND type IN ('consume', 'refund');

CREATE TRIGGER trg_credit_transactions_updated_at
  BEFORE UPDATE ON credit_transactions
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
