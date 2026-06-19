# Phase 00b: Fundación de base de datos

## Objetivo
RDS Aurora PostgreSQL con todas las tablas del ERD creadas vía migraciones, y una capa de acceso a BD reutilizable desde Lambda.

## Stack y contexto
- AWS RDS Aurora PostgreSQL
- Migraciones SQL versionadas en `packages/db/migrations/`
- Cliente `pg` (o Drizzle) en `apps/api/src/lib/db.ts`
- Lo que debe existir antes: Phase 00a

## Archivos a crear
| Archivo | Descripción |
|---|---|
| `packages/db/migrations/001_identity.sql` | `users`, `user_fiscal_profiles`, `user_credentials_ref` |
| `packages/db/migrations/002_clients_catalog.sql` | `clients`, `catalog_items` |
| `packages/db/migrations/003_invoicing.sql` | `invoices`, `invoice_items`, `invoice_recipients` |
| `packages/db/migrations/004_billing.sql` | `plans`, `subscriptions`, `credit_packages`, `credit_transactions`, `payments` |
| `packages/db/migrations/005_conversation.sql` | `whatsapp_sessions`, `messages`, `user_memory` |
| `packages/db/migrations/006_ops_audit.sql` | `reminders`, `constancia_extractions`, `audit_logs`, `webhook_events` |
| `apps/api/src/lib/db.ts` | Pool de conexión a RDS (lee credenciales de Secrets Manager / .env.local) |
| `packages/db/README.md` | Cómo correr migraciones |

## Reglas para las tablas (del ERD v5)
- Cada tabla: `id uuid PK DEFAULT gen_random_uuid()`, `created_at`, `updated_at`
- UNIQUE compuestos: `clients(user_id, rfc)`, `invoices(user_fiscal_profile_id, series, folio)`, `user_memory(user_id)`, `webhook_events(external_event_id)`
- FK del lado muchos; `webhook_events` sin FK (zona de aterrizaje cruda)
- Trigger `updated_at` automático en todas las tablas

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `packages/shared/src/types.ts` | Generar los tipos TS de TODAS las tablas del ERD |

## NO construir en esta fase
- Políticas RLS (→ ver `_exclusions.md`, scoping en capa de app por ahora)
- Cualquier endpoint o UI (solo schema + conexión)
- Datos seed (salvo `plans`, que pueden seedearse aquí o en Phase 04)

## Sanity checks
- [ ] Las 17 tablas existen en RDS (`\dt` las lista)
- [ ] Correr las migraciones desde cero en una BD limpia no da errores
- [ ] `apps/api/src/lib/db.ts` conecta y hace `SELECT 1` exitoso
- [ ] Los UNIQUE compuestos rechazan duplicados (probar insertar dos `clients` mismo user+rfc)
- [ ] El trigger de `updated_at` actualiza al hacer UPDATE
- [ ] `packages/shared/src/types.ts` tiene un tipo por tabla, sin inline

## Dependencias
Phase 00a completa.

## Tiempo estimado
~3 horas de Claude Code
