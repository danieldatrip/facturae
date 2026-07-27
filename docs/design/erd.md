# ERD — Facturae (v6)

Modelo de datos completo: **20 tablas** en 6 dominios. Código en sintaxis **Eraser**
(diagram-as-code) — pegar en [eraser.io](https://eraser.io) para visualizar.

Convenciones: tablas en plural snake_case, `id uuid` PK siempre, `created_at`/`updated_at`
en toda tabla, FK del lado muchos, m:n con tabla intermedia. Scoping por `user_id`.
Los montos usan `numeric(12,2)` y tasas `numeric(5,4)`.

```eraser
title Facturae Database Schema v6

// ============================================
// DOMAIN 1 — Identity & Account
// ============================================
users [icon: user, color: blue] {
  id uuid pk
  clerk_user_id string unique
  stripe_customer_id string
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
  facturapi_api_key_secret_arn string
  facturapi_mode enum
  created_at timestamp
  updated_at timestamp
  deleted_at timestamp
}

user_csd_certificates [icon: lock, color: red] {
  id uuid pk
  user_fiscal_profile_id uuid fk
  provider enum
  certificate_serial string
  certificate_sha256 string
  certificate_expires_at timestamp
  uploaded_to_provider_at timestamp
  status enum
  created_at timestamp
  updated_at timestamp
  deleted_at timestamp
}

// ============================================
// DOMAIN 2 — Clients & Catalog
// ============================================
clients [icon: users, color: green] {
  id uuid pk
  user_id uuid fk
  facturapi_customer_id string
  rfc string
  legal_name string
  tax_regime string
  postal_code string
  default_cfdi_use string
  email string
  whatsapp_number string
  source enum
  validation_status enum
  sat_validated_at timestamp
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
  unit_price numeric
  tax_rate numeric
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
  source_channel enum
  idempotency_key string unique
  facturapi_invoice_id string
  uuid_fiscal string
  series string
  folio string
  cfdi_use string
  subtotal numeric
  tax_total numeric
  total numeric
  currency string
  status enum
  payment_method string
  payment_form string
  pdf_s3_reference string
  xml_s3_reference string
  stamping_attempts int
  last_error_code string
  last_error_message text
  last_error_at timestamp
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
  quantity numeric
  unit_price numeric
  tax_rate numeric
  tax_object string
  subtotal numeric
  tax_amount numeric
  total numeric
  created_at timestamp
  updated_at timestamp
}

invoice_recipients [icon: send, color: yellow] {
  id uuid pk
  invoice_id uuid fk
  channel enum
  destination string
  external_message_id string
  sent_at timestamp
  delivered_at timestamp
  status enum
  last_error_message text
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
  billing_interval enum
  stripe_price_id string
  price numeric
  currency string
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
  stripe_subscription_id string unique
  stripe_customer_id string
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
  credits_granted int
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
  payment_id uuid fk
  idempotency_key string unique
  type enum
  amount int
  balance_after int
  metadata jsonb
  created_at timestamp
  updated_at timestamp
}

payments [icon: dollar-sign, color: purple] {
  id uuid pk
  user_id uuid fk
  stripe_checkout_session_id string unique
  stripe_payment_intent_id string unique
  amount numeric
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
  pending_invoice_id uuid fk
  context_data jsonb
  last_message_at timestamp
  created_at timestamp
  updated_at timestamp
}

messages [icon: message-square, color: orange] {
  id uuid pk
  whatsapp_session_id uuid fk
  webhook_event_id uuid fk
  user_id uuid fk
  role enum
  content text
  media_s3_reference string
  media_type string
  whatsapp_message_id string
  archived boolean
  processed_at timestamp
  created_at timestamp
  updated_at timestamp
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
  source_file_expires_at timestamp
  extraction_status enum
  extracted_data jsonb
  schema_version string
  confidence_score numeric
  required_manual_correction boolean
  ai_provider enum
  ai_model string
  extraction_cost numeric
  last_error_message text
  created_at timestamp
  updated_at timestamp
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
  updated_at timestamp
}

webhook_events [icon: webhook, color: red] {
  id uuid pk
  source enum
  external_event_id string
  event_type string
  payload jsonb
  signature_validated boolean
  processing_status enum
  processing_attempts int
  last_error_code string
  last_error_message text
  processed_at timestamp
  created_at timestamp
  updated_at timestamp
}

// ============================================
// RELATIONSHIPS
// ============================================
users.id < user_fiscal_profiles.user_id
user_fiscal_profiles.id < user_csd_certificates.user_fiscal_profile_id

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
payments.id < credit_transactions.payment_id
users.id < payments.user_id

users.id < whatsapp_sessions.user_id
invoices.id - whatsapp_sessions.pending_invoice_id
whatsapp_sessions.id < messages.whatsapp_session_id
webhook_events.id < messages.webhook_event_id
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

**UNIQUE / índices importantes**
- `clients(user_id, rfc) WHERE deleted_at IS NULL` — un emisor no duplica clientes activos.
- `user_fiscal_profiles(user_id) WHERE is_default = true AND deleted_at IS NULL` — un default activo.
- `user_fiscal_profiles(upper(rfc)) WHERE deleted_at IS NULL` — en el MVP, un RFC activo pertenece a un solo emisor.
- `user_csd_certificates(certificate_sha256) WHERE deleted_at IS NULL AND certificate_sha256 IS NOT NULL` — el mismo CSD no puede asociarse a dos emisores activos.
- `invoices(user_fiscal_profile_id, series, folio) WHERE deleted_at IS NULL` — folio por perfil.
- `user_memory(user_id)` — una sola memoria viva por usuario.
- `webhook_events(source, external_event_id)` — idempotencia por proveedor.
- `credit_transactions(idempotency_key)` — evita doble consumo/deposito.
- `credit_transactions(invoice_id, type) WHERE invoice_id IS NOT NULL AND type IN ('consume','refund')`
  para controlar cargos/reembolsos por factura.

**Campos nullable intencionales**
- `whatsapp_sessions.user_id` y `messages.user_id` pueden ser `NULL` para números desconocidos.
- `source_message_id` solo existe cuando la factura nace de WhatsApp.
- `payment_id`, `subscription_id`, `invoice_id` en créditos dependen del tipo de movimiento.
- `user_fiscal_profile_id` puede ser `NULL` durante la extracción inicial del onboarding fiscal; se
  vincula al perfil al guardar. `client_id` solo se usa para extracciones de clientes.

**Checks recomendados**
- `credit_packages.credits_remaining >= 0`
- `credit_packages.credits_remaining <= credit_packages.credits_granted`
- `invoice_items.quantity > 0`
- `invoice_items.unit_price >= 0`
- `catalog_items.unit_price >= 0`
- `payments.amount >= 0`
- `constancia_extractions.target_type = 'fiscal_profile'` exige `client_id IS NULL`; el perfil se
  asocia después del onboarding cuando corresponde.
- `constancia_extractions.target_type = 'client'` exige `client_id` y
  `user_fiscal_profile_id IS NULL`

**Derivados (no se capturan; son cálculo/cache)**
- Balance disponible = suma de `credit_packages.credits_remaining` de buckets vigentes.
  La fuente de verdad auditada es `credit_transactions`; `credits_remaining` es cache transaccional.
- `clients.invoices_count`, `catalog_items.times_used` = contadores por trigger o actualización
  controlada desde la lógica de timbrado.
- Excepción: `invoices.total`/`subtotal`/`tax_total` SÍ se guardan — son snapshot fiscal que
  Facturapi devuelve al timbrar.

**Secretos y archivos sensibles**
- CSD del emisor → uso temporal durante onboarding; no se conserva después de configurarlo en Facturapi.
- API keys de Facturapi/WhatsApp/Stripe/Gemini/Anthropic → Secrets Manager.
- PDFs/XML finales → S3 cifrado.
- CSF/PDFs recibidos para extracción → S3 temporal con lifecycle policy.

**webhook_events sin FK propia:** es la zona de aterrizaje cruda de eventos externos antes de
resolverlos. Otras tablas pueden referenciar un evento ya registrado para trazabilidad.

**RLS:** el MVP hace scoping en capa de app (toda query filtra por `user_id` del JWT de Clerk).
Postgres RLS queda como hardening previo a multi-cuenta (ver `_exclusions.md`).
