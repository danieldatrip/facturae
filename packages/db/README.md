# Facturae DB

Migraciones PostgreSQL del ERD v6 (Phase 00b). Las 20 tablas del modelo, en 6 dominios.

## Estructura

```text
packages/db/
  migrations/
    001_identity.sql        # users, user_fiscal_profiles, user_csd_certificates (+ extensión y trigger updated_at)
    002_clients_catalog.sql # clients, catalog_items
    003_invoicing.sql       # invoices, invoice_items, invoice_recipients
    004_billing.sql         # plans, subscriptions, payments, credit_packages, credit_transactions
    005_conversation.sql    # whatsapp_sessions, messages, user_memory
    006_ops_audit.sql       # reminders, constancia_extractions, audit_logs, webhook_events
  src/
    migrate.mjs             # runner de migraciones (Node + pg)
    index.ts                # constantes del paquete
```

## Requisitos

- PostgreSQL 16 corriendo (local: `localhost:5432`).
- O levantarlo con Docker para desarrollo local:

  ```bash
  docker run --name facturae-postgres \
    -e POSTGRES_PASSWORD=postgres \
    -e POSTGRES_DB=facturae \
    -p 5432:5432 \
    -d postgres:16-alpine
  ```

  Si el contenedor ya existe pero está apagado:

  ```bash
  docker start facturae-postgres
  ```

- La base de datos `facturae` debe existir. El comando de Docker anterior ya la crea; si usas
  un Postgres existente, puedes crearla con:

  ```bash
  node -e "const pg=require('pg');(async()=>{const c=new pg.Client({connectionString:'postgresql://postgres@localhost:5432/postgres'});await c.connect();await c.query('CREATE DATABASE facturae');await c.end()})()"
  ```

- `DATABASE_URL` y `DATABASE_SSL` definidos en `.env.local` (la raíz del monorepo).
  Ejemplo local:

  ```
  DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/facturae
  DATABASE_SSL=false
  ```

## Correr migraciones

```bash
# Aplica todas las migraciones pendientes (idempotente: cada archivo corre una sola vez)
npm run migrate --workspace packages/db

# Ver estado (aplicadas vs pendientes)
npm run migrate:status --workspace packages/db
```

El runner registra cada archivo aplicado en la tabla `schema_migrations` y corre cada
migración dentro de su propia transacción. Volver a correrlo no reaplica nada.

## Notas de diseño

- Cada tabla tiene `id uuid PK DEFAULT gen_random_uuid()`, `created_at`, `updated_at`
  y un trigger `set_updated_at()` (definido una vez en `001`).
- Montos en `numeric(12,2)`, tasas en `numeric(5,4)`; nunca `float`.
- Los UNIQUE de negocio con soft delete son índices parciales con `WHERE deleted_at IS NULL`.
- FK circulares (`invoices.source_message_id`, `messages.webhook_event_id`) se cierran con
  `ALTER TABLE ... ADD CONSTRAINT` en la migración donde ya existen ambas tablas.
- Los tipos TS de cada tabla viven en `packages/shared/src/types.ts` y deben coincidir con los enums SQL.
- RLS queda fuera del MVP: el scoping es por `user_id` en capa de app (ver `docs/mvp-phases/_exclusions.md`).
