# Phase 00b: Fundación de base de datos

## Objetivo
PostgreSQL con todas las tablas del ERD v6 creadas vía migraciones, y una capa de acceso a BD
reutilizable desde Lambda.

## Stack y contexto
- PostgreSQL 16 compatible
- Local primero: Docker Postgres o instancia local para iterar barato
- Cloud MVP: RDS PostgreSQL single-AZ o Aurora Serverless v2 si el costo lo justifica
- Migraciones SQL versionadas en `packages/db/migrations/`
- Cliente `pg` en `apps/api/src/lib/db.ts`
- Lo que debe existir antes: Phase 00a

## Archivos a crear
| Archivo | Descripción |
|---|---|
| `packages/db/migrations/001_identity.sql` | `users`, `user_fiscal_profiles`, `user_csd_certificates` |
| `packages/db/migrations/002_clients_catalog.sql` | `clients`, `catalog_items` |
| `packages/db/migrations/003_invoicing.sql` | `invoices`, `invoice_items`, `invoice_recipients` |
| `packages/db/migrations/004_billing.sql` | `plans`, `subscriptions`, `credit_packages`, `credit_transactions`, `payments` |
| `packages/db/migrations/005_conversation.sql` | `whatsapp_sessions`, `messages`, `user_memory` |
| `packages/db/migrations/006_ops_audit.sql` | `reminders`, `constancia_extractions`, `audit_logs`, `webhook_events` |
| `apps/api/src/lib/db.ts` | Pool de conexión a Postgres (lee credenciales de Secrets Manager / .env.local) |
| `packages/db/README.md` | Cómo correr migraciones |

## Reglas para las tablas (del ERD v6)
- Cada tabla: `id uuid PK DEFAULT gen_random_uuid()`, `created_at`, `updated_at`
- UNIQUE/índices clave: `clients(user_id, rfc) WHERE deleted_at IS NULL`,
  `user_fiscal_profiles(user_id) WHERE is_default = true AND deleted_at IS NULL`,
  `invoices(user_fiscal_profile_id, series, folio) WHERE deleted_at IS NULL`,
  `user_memory(user_id)`, `webhook_events(source, external_event_id)`,
  `credit_transactions(idempotency_key)`
- FK del lado muchos; `webhook_events` sin FK propia (zona de aterrizaje cruda)
- Trigger `updated_at` automático en todas las tablas
- Montos como `numeric`, nunca `float`
- Checks de créditos para impedir balances negativos en buckets

### Contrato de columnas (schema freeze)

Phase 00b genera los tipos TS de TODAS las tablas, lo que **congela el schema**: las migraciones
`001`–`006` DEBEN incluir desde el inicio toda columna que cualquier fase posterior referencia.
Las migraciones son **forward-only**: una migración ya commiteada/desplegada NUNCA se edita ni se
reordena; un cambio se hace SIEMPRE con una migración nueva `NNN_*.sql`. En una BD fiscal no hay
rollback destructivo: no se borran/renombran columnas con datos; si hay que revertir, se escribe
una migración de compensación hacia adelante. Por eso el contrato de columnas de abajo es
obligatorio en 00b.

**Quién corre las migraciones y cuándo:** las corre el dev con `npm run db:migrate` — en local
contra Docker Postgres durante toda la fase, y contra RDS una sola vez al cerrar la fase, antes de
los sanity checks en cloud. Nunca se aplican migraciones a mano en producción. Ver
`packages/db/README.md`.

**Columnas en riesgo a garantizar en las migraciones 001–006** (escaneadas de las fases
posteriores — agrupadas por tabla):
- `users`: `clerk_user_id`, `onboarding_completed`, `stripe_customer_id`.
- `user_fiscal_profiles`: `facturapi_organization_id`, `facturapi_api_key_secret_arn`,
  `is_default`, `deleted_at`.
- `clients`: `source`, `facturapi_customer_id`, `sat_validated_at`.
- `catalog_items`: `sat_product_key`, `sat_unit_key`, `tax_object`, `item_type`,
  `sat_key_validated_at`.
- `invoices`: `user_id`, `user_fiscal_profile_id`, `series`, `folio`, `status`,
  `stamping_attempts`, `source_channel`, `source_message_id`, `uuid_fiscal` (UUID/folio fiscal del SAT),
  `total` (snapshot fiscal), `xml_s3_reference`, `pdf_s3_reference`, `last_error_code`,
  `last_error_message`, `last_error_at`, `cancelled_at`, `deleted_at`.
- `plans`: `credits_expire_days`.
- `credit_packages`: `credits_remaining`, `source`, `expires_at`.
- `credit_transactions`: `idempotency_key` (UNIQUE), `balance_after`.
- `whatsapp_sessions`: `user_id`, `pending_invoice_id`, `phone_number`.
- `user_memory`: `last_recap_at`, `messages_processed`.
- `constancia_extractions`: `target_type`, `task_type`, `ai_provider`, `ai_model`, `tokens_in`,
  `tokens_out`, `extraction_cost`, `confidence_score`, `input_doc_shape_hash`.

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `packages/shared/src/types.ts` | Generar los tipos TS de TODAS las tablas del ERD |

## NO construir en esta fase
- Políticas RLS (→ ver `_exclusions.md`, scoping en capa de app por ahora)
- Cualquier endpoint o UI (solo schema + conexión)
- Datos seed (salvo `plans`, que pueden seedearse aquí o en Phase 04)
- ORM avanzado (Drizzle/Prisma) hasta que el schema deje de moverse

## Sanity checks
- [x] Las 20 tablas existen en Postgres (`\dt` las lista)
- [x] Correr las migraciones desde cero en una BD limpia no da errores
- [x] `apps/api/src/lib/db.ts` conecta y hace `SELECT 1` exitoso
- [x] Los UNIQUE/índices parciales rechazan duplicados activos y permiten soft delete correcto
- [x] El trigger de `updated_at` actualiza al hacer UPDATE
- [x] `packages/shared/src/types.ts` tiene un tipo por tabla, sin inline
- [x] `webhook_events` permite el mismo `external_event_id` en fuentes distintas, pero no duplicado en la misma fuente
- [ ] El schema se valida columna por columna contra `docs/design/erd.md` y contra el contrato de columnas (schema freeze): cada columna en riesgo existe en las migraciones 001–006 (verificable por grep) y aparece en su tipo TS en `packages/shared/src/types.ts`; ninguna fase posterior necesita un ALTER TABLE ni una migración 007 imprevista por una columna que debía existir desde ahora

## Dependencias
Phase 00a completa.

## Tiempo estimado
~3 horas de Claude Code
