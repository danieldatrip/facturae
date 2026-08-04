// Tipos compartidos de Facturae.
//
// Una fila por tabla del ERD v6 (Phase 00b). Son la forma cruda que devuelve `pg`:
//   - uuid / text            -> string
//   - timestamptz            -> Date (pg parsea a Date por defecto)
//   - numeric                -> string (pg lo devuelve como string para no perder precisión)
//   - integer                -> number
//   - jsonb                  -> Json
// Los enums se definen UNA sola vez aquí y deben coincidir con las migraciones SQL.

export type HealthStatus = {
  status: "ok"
}

/** Valor JSON arbitrario (columnas jsonb). */
export type Json =
  | string
  | number
  | boolean
  | null
  | Json[]
  | { [key: string]: Json }

// ---------------------------------------------------------------------------
// Enums (deben coincidir con CREATE TYPE ... AS ENUM en packages/db/migrations)
// ---------------------------------------------------------------------------
export type UserStatus = "active" | "suspended" | "inactive"
export type FacturapiMode = "test" | "live"
export type CsdProvider = "facturapi"
export type CsdStatus = "pending" | "uploaded" | "active" | "expired" | "revoked" | "failed"

export type ClientSource = "manual" | "whatsapp" | "extraction" | "import"
export type ValidationStatus = "pending" | "valid" | "invalid"
export type CatalogItemType = "product" | "service"

export type InvoiceSourceChannel = "whatsapp" | "panel" | "api"
export type InvoiceStatus =
  | "draft"
  | "stamping"
  | "stamped"
  | "stamp_failed"
  | "delivery_failed"
  | "cancelled"
export type RecipientChannel = "whatsapp" | "email"
export type RecipientStatus = "pending" | "sent" | "delivered" | "failed"

export type PlanType = "subscription" | "package"
export type BillingInterval = "month" | "year" | "one_time"
export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "incomplete"
  | "unpaid"
  | "cancelled"
export type CreditPackageSource = "subscription" | "purchase" | "bonus" | "adjustment"
export type CreditTransactionType = "grant" | "consume" | "refund" | "expire" | "adjustment"
export type PaymentMethodType = "card" | "oxxo" | "spei" | "other"
export type PaymentStatus = "pending" | "succeeded" | "failed" | "refunded"

export type MessageRole = "user" | "assistant" | "system"

export type ReminderType = "memory_recap" | "invoice_followup" | "custom"
export type ReminderStatus = "pending" | "sent" | "cancelled" | "failed"
export type ExtractionTargetType = "fiscal_profile" | "client"
export type ExtractionStatus = "pending" | "processing" | "completed" | "failed"
export type AiProvider = "gemini" | "anthropic" | "openai"
export type WebhookSource = "whatsapp" | "stripe" | "facturapi"
export type WebhookProcessingStatus =
  | "pending"
  | "processing"
  | "processed"
  | "failed"
  | "ignored"

// ---------------------------------------------------------------------------
// Dominio 1 — Identity & Account
// ---------------------------------------------------------------------------
export type User = {
  id: string
  clerk_user_id: string
  stripe_customer_id: string | null
  phone_number: string | null
  email: string | null
  full_name: string | null
  status: UserStatus
  onboarding_completed: boolean
  preferred_language: string
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

export type MeResponse = {
  user: Pick<
    User,
    | "id"
    | "clerk_user_id"
    | "stripe_customer_id"
    | "phone_number"
    | "email"
    | "full_name"
    | "status"
    | "onboarding_completed"
    | "preferred_language"
    | "created_at"
    | "updated_at"
  >
}

export type UserFiscalProfile = {
  id: string
  user_id: string
  rfc: string
  legal_name: string
  tax_regime: string
  postal_code: string
  is_default: boolean
  facturapi_organization_id: string | null
  facturapi_api_key_secret_arn: string | null
  facturapi_mode: FacturapiMode
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

export type UserCsdCertificate = {
  id: string
  user_fiscal_profile_id: string
  provider: CsdProvider
  certificate_serial: string | null
  certificate_sha256: string | null
  certificate_expires_at: Date | null
  uploaded_to_provider_at: Date | null
  status: CsdStatus
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

// ---------------------------------------------------------------------------
// Phase 01 - Fiscal onboarding
// ---------------------------------------------------------------------------
export type FiscalAddressDraft = {
  street: string
  exterior: string
  interior: string
  neighborhood: string
  city: string
  municipality: string
  state: string
}

export type FiscalProfileDraft = {
  rfc: string
  legal_name: string
  tax_regime: string
  postal_code: string
  address: FiscalAddressDraft
}

export type FiscalExtractionResult = FiscalProfileDraft & {
  confidence_score: number | null
  missing_fields: string[]
}

export type OnboardingExtractResponse = {
  extraction_id: string
  data: FiscalExtractionResult
}

export type OnboardingSaveInput = FiscalProfileDraft & {
  extraction_id: string
}

export type OnboardingSaveResponse = {
  user_fiscal_profile_id: string
  onboarding_completed: true
}

export type FacturapiCertificateMetadata = {
  certificate_serial: string | null
  certificate_expires_at: Date | null
}

export type DocumentExtraction = {
  data: FiscalExtractionResult
  provider: AiProvider
  model: string
  cost: string | null
}

export type MultipartFile = {
  field_name: string
  file_name: string
  mime_type: string
  contents: Uint8Array
}

export type MultipartFormData = {
  fields: Record<string, string>
  files: Record<string, MultipartFile>
}

// ---------------------------------------------------------------------------
// Dominio 2 — Clients & Catalog
// ---------------------------------------------------------------------------
export type Client = {
  id: string
  user_id: string
  facturapi_customer_id: string | null
  rfc: string
  legal_name: string
  tax_regime: string | null
  postal_code: string | null
  default_cfdi_use: string | null
  email: string | null
  whatsapp_number: string | null
  source: ClientSource
  validation_status: ValidationStatus
  sat_validated_at: Date | null
  invoices_count: number
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

// Catalogo SAT c_UsoCFDI vigente, capturado verbatim del propio Facturapi
// (docs/design/facturapi-errors.md, error not_allowed sobre "use").
export const CFDI_USE_VALUES = [
  "G01", "G02", "G03",
  "I01", "I02", "I03", "I04", "I05", "I06", "I07", "I08",
  "D01", "D02", "D03", "D04", "D05", "D06", "D07", "D08", "D09", "D10",
  "S01", "CP01", "CN01", "P01",
] as const

export type CfdiUse = (typeof CFDI_USE_VALUES)[number]

// Phase 02 - CRUD de clientes en el panel.
// Los campos opcionales viajan como string vacio y se guardan como NULL en BD.
export type ClientSaveInput = {
  rfc: string
  legal_name: string
  tax_regime: string
  postal_code: string
  default_cfdi_use: string
  email: string
  whatsapp_number: string
}

export type ClientResponse = {
  client: Client
}

export type ClientsListResponse = {
  clients: Client[]
}

export type CatalogItem = {
  id: string
  user_id: string
  item_type: CatalogItemType
  description: string
  sat_product_key: string | null
  sat_unit_key: string | null
  unit_price: string
  tax_rate: string
  tax_object: string | null
  sat_key_validated_at: Date | null
  times_used: number
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

// ---------------------------------------------------------------------------
// Dominio 3 — Invoicing
// ---------------------------------------------------------------------------
export type Invoice = {
  id: string
  user_id: string
  user_fiscal_profile_id: string
  client_id: string | null
  source_message_id: string | null
  source_channel: InvoiceSourceChannel
  idempotency_key: string
  facturapi_invoice_id: string | null
  uuid_fiscal: string | null
  series: string | null
  folio: string | null
  cfdi_use: string | null
  subtotal: string | null
  tax_total: string | null
  total: string | null
  currency: string
  status: InvoiceStatus
  payment_method: string | null
  payment_form: string | null
  pdf_s3_reference: string | null
  xml_s3_reference: string | null
  stamping_attempts: number
  last_error_code: string | null
  last_error_message: string | null
  last_error_at: Date | null
  stamped_at: Date | null
  cancelled_at: Date | null
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

export type InvoiceItem = {
  id: string
  invoice_id: string
  catalog_item_id: string | null
  description: string
  sat_product_key: string | null
  sat_unit_key: string | null
  quantity: string
  unit_price: string
  tax_rate: string
  tax_object: string | null
  subtotal: string
  tax_amount: string
  total: string
  created_at: Date
  updated_at: Date
}

export type InvoiceRecipient = {
  id: string
  invoice_id: string
  channel: RecipientChannel
  destination: string
  external_message_id: string | null
  sent_at: Date | null
  delivered_at: Date | null
  status: RecipientStatus
  last_error_message: string | null
  created_at: Date
  updated_at: Date
}

// ---------------------------------------------------------------------------
// Dominio 4 — Monetization
// ---------------------------------------------------------------------------
export type Plan = {
  id: string
  code: string
  name: string
  type: PlanType
  billing_interval: BillingInterval | null
  stripe_price_id: string | null
  price: string
  currency: string
  invoice_count: number | null
  credits_expire_days: number | null
  features: Json
  is_active: boolean
  created_at: Date
  updated_at: Date
}

export type Subscription = {
  id: string
  user_id: string
  plan_id: string
  stripe_subscription_id: string | null
  stripe_customer_id: string | null
  status: SubscriptionStatus
  current_period_start: Date | null
  current_period_end: Date | null
  cancel_at_period_end: boolean
  cancelled_at: Date | null
  created_at: Date
  updated_at: Date
}

export type Payment = {
  id: string
  user_id: string
  stripe_checkout_session_id: string | null
  stripe_payment_intent_id: string | null
  amount: string
  currency: string
  payment_method_type: PaymentMethodType | null
  status: PaymentStatus
  concept: string | null
  paid_at: Date | null
  created_at: Date
  updated_at: Date
}

export type CreditPackage = {
  id: string
  user_id: string
  plan_id: string | null
  payment_id: string | null
  subscription_id: string | null
  source: CreditPackageSource
  credits_granted: number
  credits_remaining: number
  expires_at: Date | null
  purchased_at: Date
  created_at: Date
  updated_at: Date
}

export type CreditTransaction = {
  id: string
  user_id: string
  credit_package_id: string | null
  invoice_id: string | null
  payment_id: string | null
  idempotency_key: string
  type: CreditTransactionType
  amount: number
  balance_after: number | null
  metadata: Json
  created_at: Date
  updated_at: Date
}

// ---------------------------------------------------------------------------
// Dominio 5 — Conversation & Memory
// ---------------------------------------------------------------------------
export type WhatsappSession = {
  id: string
  user_id: string | null
  phone_number: string
  current_state: string | null
  pending_invoice_id: string | null
  context_data: Json
  last_message_at: Date | null
  created_at: Date
  updated_at: Date
}

export type Message = {
  id: string
  whatsapp_session_id: string
  webhook_event_id: string | null
  user_id: string | null
  role: MessageRole
  content: string | null
  media_s3_reference: string | null
  media_type: string | null
  whatsapp_message_id: string | null
  archived: boolean
  processed_at: Date | null
  created_at: Date
  updated_at: Date
}

export type UserMemory = {
  id: string
  user_id: string
  summary_md: string | null
  known_clients: Json
  frequent_products: Json
  last_recap_at: Date | null
  messages_processed: number
  created_at: Date
  updated_at: Date
}

// ---------------------------------------------------------------------------
// Dominio 6 — Operations & Audit
// ---------------------------------------------------------------------------
export type Reminder = {
  id: string
  user_id: string
  type: ReminderType
  related_invoice_id: string | null
  scheduled_for: Date
  status: ReminderStatus
  sent_at: Date | null
  created_at: Date
  updated_at: Date
}

export type ConstanciaExtraction = {
  id: string
  user_id: string
  target_type: ExtractionTargetType
  user_fiscal_profile_id: string | null
  client_id: string | null
  source_file_s3_reference: string | null
  source_file_expires_at: Date | null
  extraction_status: ExtractionStatus
  extracted_data: Json | null
  schema_version: string | null
  confidence_score: string | null
  required_manual_correction: boolean
  ai_provider: AiProvider | null
  ai_model: string | null
  extraction_cost: string | null
  last_error_message: string | null
  created_at: Date
  updated_at: Date
}

export type AuditLog = {
  id: string
  user_id: string | null
  action: string
  resource_type: string | null
  resource_id: string | null
  ip_address: string | null
  user_agent: string | null
  metadata: Json
  created_at: Date
  updated_at: Date
}

export type WebhookEvent = {
  id: string
  source: WebhookSource
  external_event_id: string
  event_type: string | null
  payload: Json
  signature_validated: boolean
  processing_status: WebhookProcessingStatus
  processing_attempts: number
  last_error_code: string | null
  last_error_message: string | null
  processed_at: Date | null
  created_at: Date
  updated_at: Date
}
