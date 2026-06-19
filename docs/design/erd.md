# ERD — Facturae (v5)

Modelo de datos completo: 17 tablas en 6 dominios. Código en sintaxis **Eraser**
(diagram-as-code) — pegar en [eraser.io](https://eraser.io) para visualizar.

Convenciones: tablas en plural snake_case, `id uuid` PK siempre, `created_at`/`updated_at`
en toda tabla, FK del lado muchos, m:n con tabla intermedia. Scoping por `user_id`.

```eraser
title Facturae Database Schema v5

// ============================================
// DOMAIN 1 — Identity & Account
// ============================================
users [icon: user, color: blue] {
  id uuid pk
  clerk_user_id string unique
  phone_number string unique
  email string
  full_name string
  status enum
  onboarding_completed boolean
  preferred_language string
  created_at timestamp
  updated_at timestamp
  deleted_at timestamp
}

user_fiscal_profiles [icon: file-text, color: blue] {
  id uuid pk
  user_id uuid fk
  rfc string
  legal_name string
  tax_regime string
  postal_code string
  is_default boolean
  facturapi_organization_id string
  created_at timestamp
  updated_at timestamp
  deleted_at timestamp
}

user_credentials_ref [icon: lock, color: red] {
  id uuid pk
  user_fiscal_profile_id uuid fk
  cer_secret_arn string
  key_secret_arn string
  password_secret_arn string
  certificate_serial string
  certificate_expires_at timestamp
  status enum
  created_at timestamp
  updated_at timestamp
}

// ============================================
// DOMAIN 2 — Clients & Catalog
// ============================================
clients [icon: users, color: green] {
  id uuid pk
  user_id uuid fk
  rfc string
  legal_name string
  tax_regime string
  postal_code string
  default_cfdi_use string
  email string
  whatsapp_number string
  source enum
  invoices_count int
  created_at timestamp
  updated_at timestamp
  deleted_at timestamp
}

catalog_items [icon: tag, color: green] {
  id uuid pk
  user_id uuid fk
  item_type enum
  description string
  sat_product_key string
  sat_unit_key string
  unit_price decimal
  tax_rate decimal
  tax_object string
  sat_key_validated_at timestamp
  times_used int
  created_at timestamp
  updated_at timestamp
  deleted_at timestamp
}

// ============================================
// DOMAIN 3 — Invoicing
// ============================================
invoices [icon: file, color: yellow] {
  id uuid pk
  user_id uuid fk
  user_fiscal_profile_id uuid fk
  client_id uuid fk
  source_message_id uuid fk
  facturapi_invoice_id string
  uuid_fiscal string
  series string
  folio string
  cfdi_use string
  subtotal decimal
  tax_total decimal
  total decimal
  currency string
  status enum
  payment_method string
  payment_form string
  pdf_s3_reference string
  xml_s3_reference string
  stamped_at timestamp
  cancelled_at timestamp
  created_at timestamp
  updated_at timestamp
  deleted_at timestamp
}

invoice_items [icon: list, color: yellow] {
  id uuid pk
  invoice_id uuid fk
  catalog_item_id uuid fk
  description string
  sat_product_key string
  sat_unit_key string
  quantity decimal
  unit_price decimal
  tax_rate decimal
  tax_object string
  subtotal decimal
  tax_amount decimal
  total decimal
  created_at timestamp
  updated_at timestamp
}

invoice_recipients [icon: send, color: yellow] {
  id uuid pk
  invoice_id uuid fk
  channel enum
  destination string
  sent_at timestamp
  status enum
  created_at timestamp
  updated_at timestamp
}

// ============================================
// DOMAIN 4 — Monetization
// ============================================
plans [icon: grid, color: purple] {
  id uuid pk
  code string unique
  name string
  type enum
  price decimal
  invoice_count int
  credits_expire_days int
  features jsonb
  is_active boolean
  created_at timestamp
  updated_at timestamp
}

subscriptions [icon: repeat, color: purple] {
  id uuid pk
  user_id uuid fk
  plan_id uuid fk
  stripe_subscription_id string
  status enum
  current_period_start timestamp
  current_period_end timestamp
  cancel_at_period_end boolean
  cancelled_at timestamp
  created_at timestamp
  updated_at timestamp
}

credit_packages [icon: credit-card, color: purple] {
  id uuid pk
  user_id uuid fk
  plan_id uuid fk
  payment_id uuid fk
  subscription_id uuid fk
  source enum
  credits_purchased int
  credits_remaining int
  expires_at timestamp
  purchased_at timestamp
  created_at timestamp
  updated_at timestamp
}

credit_transactions [icon: activity, color: purple] {
  id uuid pk
  user_id uuid fk
  credit_package_id uuid fk
  invoice_id uuid fk
  type enum
  amount int
  balance_after int
  created_at timestamp
}

payments [icon: dollar-sign, color: purple] {
  id uuid pk
  user_id uuid fk
  stripe_payment_intent_id string
  amount decimal
  currency string
  payment_method_type enum
  status enum
  concept string
  paid_at timestamp
  created_at timestamp
  updated_at timestamp
}

// ============================================
// DOMAIN 5 — Conversation & Memory
// ============================================
whatsapp_sessions [icon: message-circle, color: orange] {
  id uuid pk
  user_id uuid fk
  phone_number string
  current_state string
  context_data jsonb
  last_message_at timestamp
  created_at timestamp
  updated_at timestamp
}

messages [icon: message-square, color: orange] {
  id uuid pk
  whatsapp_session_id uuid fk
  user_id uuid fk
  role enum
  content text
  media_url string
  media_type string
  whatsapp_message_id string
  archived boolean
  created_at timestamp
}

user_memory [icon: brain, color: orange] {
  id uuid pk
  user_id uuid fk
  summary_md text
  known_clients jsonb
  frequent_products jsonb
  last_recap_at timestamp
  messages_processed int
  created_at timestamp
  updated_at timestamp
}

// ============================================
// DOMAIN 6 — Operations & Audit
// ============================================
reminders [icon: bell, color: orange] {
  id uuid pk
  user_id uuid fk
  type enum
  related_invoice_id uuid fk
  scheduled_for timestamp
  status enum
  sent_at timestamp
  created_at timestamp
  updated_at timestamp
}

constancia_extractions [icon: camera, color: orange] {
  id uuid pk
  user_id uuid fk
  target_type enum
  user_fiscal_profile_id uuid fk
  client_id uuid fk
  source_file_s3_reference string
  extraction_status enum
  extracted_data jsonb
  confidence_score decimal
  required_manual_correction boolean
  ai_provider enum
  ai_model string
  extraction_cost decimal
  created_at timestamp
}

audit_logs [icon: shield, color: red] {
  id uuid pk
  user_id uuid fk
  action string
  resource_type string
  resource_id uuid
  ip_address string
  user_agent string
  metadata jsonb
  created_at timestamp
}

webhook_events [icon: webhook, color: red] {
  id uuid pk
  source enum
  external_event_id string unique
  event_type string
  payload jsonb
  processing_status enum
  processed_at timestamp
  created_at timestamp
}

// ============================================
// RELATIONSHIPS
// ============================================
users.id < user_fiscal_profiles.user_id
user_fiscal_profiles.id - user_credentials_ref.user_fiscal_profile_id

users.id < clients.user_id
users.id < catalog_items.user_id

users.id < invoices.user_id
user_fiscal_profiles.id < invoices.user_fiscal_profile_id
clients.id < invoices.client_id
messages.id < invoices.source_message_id
invoices.id < invoice_items.invoice_id
catalog_items.id < invoice_items.catalog_item_id
invoices.id < invoice_recipients.invoice_id

plans.id < subscriptions.plan_id
users.id < subscriptions.user_id
plans.id < credit_packages.plan_id
users.id < credit_packages.user_id
payments.id - credit_packages.payment_id
subscriptions.id < credit_packages.subscription_id
users.id < credit_transactions.user_id
credit_packages.id < credit_transactions.credit_package_id
invoices.id < credit_transactions.invoice_id
users.id < payments.user_id

users.id < whatsapp_sessions.user_id
whatsapp_sessions.id < messages.whatsapp_session_id
users.id < messages.user_id
users.id - user_memory.user_id

users.id < reminders.user_id
invoices.id < reminders.related_invoice_id
users.id < constancia_extractions.user_id
user_fiscal_profiles.id < constancia_extractions.user_fiscal_profile_id
clients.id < constancia_extractions.client_id
users.id < audit_logs.user_id
```

## Notas de implementación (lo que el diagrama no dibuja)

**UNIQUE compuestos**
- `clients(user_id, rfc)` — un emisor no duplica el mismo RFC de cliente
- `invoices(user_fiscal_profile_id, series, folio)` — folio consecutivo por perfil
- `user_memory(user_id)` — una sola memoria viva por usuario (relación 1:1)
- `webhook_events(external_event_id)` — el seguro de idempotencia

**Derivados (no se capturan; son cálculo/cache)**
- Balance de créditos = suma de `credit_packages.credits_remaining` de buckets vigentes.
  La fuente de verdad es `credit_transactions` (ledger inmutable).
- `clients.invoices_count`, `catalog_items.times_used` = contadores por trigger.
- Excepción: `invoices.total`/`subtotal`/`tax_total` SÍ se guardan — son snapshot fiscal
  que Facturapi devuelve al timbrar (no se recalculan).

**Secretos (NO en la BD)**
- CSD del emisor → S3 + Secrets Manager; `user_credentials_ref` solo guarda los ARN.
- API keys de Facturapi/WhatsApp/Stripe/Gemini/Anthropic → Secrets Manager a nivel app.

**webhook_events sin FK:** es la zona de aterrizaje cruda de eventos externos (WhatsApp,
Stripe) antes de resolverlos. Idempotencia por `external_event_id`.

**RLS:** el MVP hace scoping en capa de app (toda query filtra por `user_id` del JWT de
Clerk). Postgres RLS queda como hardening previo a multi-cuenta (ver `_exclusions.md`).
