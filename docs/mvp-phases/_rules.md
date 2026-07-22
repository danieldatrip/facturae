# Reglas globales del proyecto — Facturae

Claude Code debe leer este archivo al iniciar CUALQUIER fase.
Estas reglas aplican a todo el proyecto, sin excepción.

## Qué es Facturae
App de facturación CFDI 4.0 por WhatsApp. El emisor manda un PDF (constancia/ticket)
o un mensaje, la IA extrae los datos, se confirma en el chat y se timbra vía Facturapi.
MVP fase 1 = un solo emisor por cuenta. Existe también un panel web admin (React).

Glosario de términos fiscales: ver [_glossary.md](./_glossary.md).

## Stack (versiones exactas)
- **Frontend (panel admin):** React 18 + Vite + TypeScript strict + Tailwind CSS v3 + shadcn/ui
- **Backend:** AWS Lambda (Node.js 20 / TypeScript) + API Gateway (HTTP API)
- **BD:** PostgreSQL 16 compatible. MVP cloud: RDS PostgreSQL single-AZ o Aurora Serverless v2
  si el costo lo justifica (cliente: `pg`; evaluar Drizzle después de estabilizar el schema)
- **Auth:** Clerk (panel y verificación de JWT en Lambda)
- **Secretos:** AWS Secrets Manager (NUNCA secretos en BD ni en .env commiteado)
- **Storage:** AWS S3 (XML/PDF de facturas, PDFs recibidos)
- **Scheduler:** AWS EventBridge (cron de memoria y recordatorios)
- **IaC / deploy:** AWS SAM (`infra/template.yaml`)
- **Integraciones:** Facturapi (CFDI), WhatsApp Cloud API (Meta), Stripe (billing), AI Router (Gemini + Anthropic)

## Estructura del monorepo
```
facturae/
  apps/
    admin/        # React + Vite + Tailwind + shadcn (panel)
    api/          # Lambdas: src/functions/* (handlers), src/lib/* (lógica)
  packages/
    db/           # migrations/NNN_*.sql + schema
    shared/       # tipos TypeScript compartidos (src/types.ts)
  infra/          # AWS SAM (template.yaml)
  docs/mvp-phases/
```

`infra/template.yaml` es la única fuente de infraestructura. Las fases pueden crear/modificar
handlers en `apps/api`, pero las rutas, permisos, buckets, secrets y schedules se declaran en `infra/`.

## Orden de fases
**Orden canónico de fases (implementar UNA por sesión, en este orden):**
`00a → 00d → 00e → 00b → 00c → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11 → 12`

00d (cuentas externas + fixtures de prueba) y 00e (smoke-stamp de una factura hardcodeada contra el sandbox
de Facturapi) corren ANTES de 00b para desriesgar el camino fiscal antes de invertir en las ~20 tablas, auth
y panel: si Facturapi no timbra el caso más simple, el resto del modelo no importa.

## Entorno de desarrollo (dev loop)
Dos bucles claramente separados. NO se despliega a AWS para iterar.

**Inner loop (local, el 95% del trabajo):**
- API: `sam local start-api -t infra/template.yaml --env-vars env.local.json` levanta los Lambda + API Gateway
  en `localhost:3000` (requiere Docker corriendo).
- BD: Postgres 16 en Docker (`docker compose up -d db`, expone `localhost:5432`). NUNCA se itera contra RDS.
- Frontend: `npm run dev --workspace apps/admin` (Vite en `localhost:5173`, apunta al API local).
- Config/secretos locales: `.env.local` (en `.gitignore`). El `sam local start-api` los inyecta vía
  `env.local.json` / `--env-vars`.

**Outer loop (cloud, solo al cerrar la fase):**
- `sam build -t infra/template.yaml && sam deploy` despliega a AWS.
- Validar con los sanity checks de la fase contra el stack desplegado y leer logs con `sam logs` / CloudWatch.

**Migraciones (un solo runner, mismo SQL en local y cloud):**
- `npm run db:migrate` aplica `packages/db/migrations/NNN_*.sql` en orden contra la BD apuntada por `DATABASE_URL`.
- Local: `DATABASE_URL` viene de `.env.local` (Docker Postgres). Cloud: `DATABASE_URL`/credenciales se leen de
  Secrets Manager; correr el runner apuntando a RDS al cerrar la fase. Ver `packages/db/README.md`.

**Dónde vive cada secreto:**
- **Local (`.env.local`):** `DATABASE_URL`, keys de Facturapi (sandbox), WhatsApp (token/verify token/phone
  number id), Stripe (test), Gemini, Anthropic, Clerk. Todo de pruebas/sandbox.
- **Cloud (Secrets Manager):** las MISMAS claves pero de los entornos reales; los Lambda las leen vía
  `apps/api/src/lib/secrets.ts`. NUNCA secretos en BD ni en `.env` commiteado.

**Túnel para webhooks (inner loop):** para probar el webhook público en el inner loop, exponer
`sam local start-api` (puerto 3000) a internet con un túnel **ngrok** (`ngrok http 3000`) y registrar la URL
HTTPS resultante como Callback URL en el panel de Meta/Stripe; como alternativa válida cuando el túnel no
aplique, desplegar a un stack de pruebas (`sam deploy`) y observar `sam logs` / CloudWatch.

## Convenciones de código
- Tablas en BD: minúsculas, plural, snake_case (`invoice_items`, no `InvoiceItems`)
- Componentes React: PascalCase (`InvoiceCard.tsx`)
- Funciones y variables: camelCase
- Tipos TypeScript: en `packages/shared/src/types.ts`, NUNCA inline ni duplicados
- Lógica de acceso a BD: en `apps/api/src/lib/[entidad].ts`, nunca en el handler directo
- Un handler Lambda = una responsabilidad

## Reglas de BD
- Toda tabla tiene `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`, `created_at`, `updated_at`
- Usar `numeric(12,2)` para montos monetarios y `numeric(5,4)` para tasas/impuestos; nunca `float`
- NUNCA almacenar datos calculables (totales que se derivan, conteos, estatus derivables)
  — excepción: snapshots fiscales (`invoices.total`) que Facturapi regresa al timbrar SÍ se guardan
- FK siempre en el lado "muchos"
- m:n siempre con tabla intermedia
- **Scoping por usuario:** toda query filtra por `user_id` extraído del JWT verificado de Clerk.
  (Postgres RLS queda como hardening de v2 — ver `_exclusions.md`.)
- El balance de créditos es derivable de `credit_transactions`; `credit_packages.credits_remaining`
  es cache. La fuente de verdad es el ledger.
- El consumo de créditos usa transacción SQL + row locks (`FOR UPDATE`) sobre buckets vigentes.
- Cuando haya soft delete, los UNIQUE de negocio deben ser índices parciales con `deleted_at IS NULL`
  o tener una ruta explícita de restauración.
- Estados y enums se definen una sola vez en migraciones + `packages/shared/src/types.ts`.
- **Schema-freeze (migraciones forward-only):** Phase 00b genera los tipos TS de TODAS las tablas y con eso
  congela el schema. Las migraciones `001`–`006` DEBEN incluir desde el inicio toda columna que cualquier
  fase posterior referencia (Phase 00b impone el contrato completo de columnas). Las migraciones son
  **forward-only**: una migración ya commiteada/desplegada NUNCA se edita ni se reordena; todo cambio se hace
  SIEMPRE con una migración nueva `NNN_*.sql`. En una BD fiscal no hay rollback destructivo: no se borran/
  renombran columnas con datos; si hay que revertir, se escribe una migración de compensación hacia adelante.

## Reglas de secretos (crítico — app fiscal)
- CSD del emisor (.cer/.key/password) → uso temporal para subirlo a Facturapi; NO se conserva
  después del onboarding exitoso. La BD solo guarda metadata del certificado y organización.
- API keys de Facturapi, WhatsApp, Stripe, Gemini, Anthropic → Secrets Manager a nivel app.
- En local, usar `.env.local` (en `.gitignore`); en AWS, leer de Secrets Manager.

## Reglas de integraciones
- **Idempotencia:** todo webhook entrante (WhatsApp, Stripe, Facturapi futuro) se registra en
  `webhook_events` por `(source, external_event_id)` ANTES de procesar. Si ya existe, se ignora.
- **Firmas:** todo webhook público valida firma/token del proveedor antes de ejecutar lógica de negocio.
- **Webhooks rápidos:** si el proveedor recomienda responder rápido (ej. Stripe), registrar el evento,
  devolver 2xx y procesar en una función/job separado cuando aplique.
- **AI Router:** el código NUNCA llama a Gemini/Anthropic directo. Todo pasa por
  `apps/api/src/lib/ai/router.ts`, que decide proveedor por tarea y registra modelo + costo.
- **Auth abstraída:** el panel NUNCA llama a Clerk en 50 lugares; usa un módulo `lib/auth/`.
- **Wrappers de proveedores:** Facturapi, WhatsApp, Stripe, Clerk, S3, Secrets e IA se consumen solo
  desde módulos `apps/api/src/lib/*`; los handlers no llaman SDKs externos directo.

## Reglas de timbrado y consistencia
- Facturapi + S3 + RDS + créditos NO son una transacción ACID única. El flujo debe ser recuperable.
- Toda factura debe tener estados explícitos: `draft`, `stamping`, `stamped`, `stamp_failed`,
  `delivery_failed`, `cancelled` (futuro).
- El `invoice.id` se usa como idempotency key interna para intentos de timbrado y consumo de crédito.
- Se permite pre-consumir/reservar crédito antes de Facturapi solo si existe reembolso automático
  e idempotente cuando el timbrado falla, más reconciliación de procesos atascados.
- Si el timbrado fue exitoso pero falló S3 o WhatsApp, la factura queda `stamped` con error operativo
  recuperable; no se vuelve a timbrar.
- Guardar errores normalizados (`error_code`, `error_message`, `last_error_at`) en la entidad afectada.
- **Corrección de montos CFDI:** todo cálculo fiscal (subtotal, IVA 16%, retenciones de ISR/IVA, total) se hace
  con aritmética `numeric`, NUNCA `float`; tasas en `numeric(5,4)`, montos en `numeric(12,2)`.
- Redondeo a 2 decimales (centavos de peso) por concepto/línea antes de sumar, siguiendo las reglas de redondeo
  del SAT; no se redondea solo el gran total.
- Facturapi es la autoridad del cálculo timbrado: tras timbrar, se RECONCILIAN los totales que Facturapi DEVUELVE
  contra los que se enviaron. Si difieren más allá de la tolerancia de centavos, NO se marca `stamped` sin revisar;
  se guarda como error recuperable (`last_error_*`). Los snapshots que se persisten (`invoices.total`, etc.) son
  los DEVUELTOS por Facturapi.

## Manejo de errores
- Siempre `try/catch`; nunca silenciar errores
- Un timbrado fallido de Facturapi se guarda con su mensaje de error, no se pierde
- Errores de cara al usuario (WhatsApp/panel) son legibles, no stack traces
- Logs sin secretos, sin CSD, sin passwords, sin XML completo y sin datos fiscales innecesarios.

## Git / GitHub (se desarrolla en VS Code)
- Repo en GitHub desde la fase 00a
- Rama `main` protegida; trabajar en ramas `feat/phase-NN-[nombre]`
- Un commit al cerrar cada fase: `feat: phase NN - [nombre]`
- PR a `main` por fase (aunque seas solo tú: deja historial limpio)

## Cómo terminar una fase
1. `npm run lint` limpio (en el workspace que tocaste)
2. `npm run build` / `tsc --noEmit` sin errores
3. Correr los sanity checks de la fase
4. Commit `feat: phase NN - [nombre]` y push a la rama

## Lo que NO existe todavía (ver `_exclusions.md` para el detalle)
- Multi-cuenta / contadores con varios RFC operando a la vez
- Flujo del receptor (escaneo de QR para pedir factura)
- Cancelación de CFDI y complementos de pago
- Postgres RLS atado a sesión (MVP usa scoping en capa de app)
- App móvil nativa del panel
