# Reglas globales del proyecto — Facturae

Claude Code debe leer este archivo al iniciar CUALQUIER fase.
Estas reglas aplican a todo el proyecto, sin excepción.

## Qué es Facturae
App de facturación CFDI 4.0 por WhatsApp. El emisor manda un PDF (constancia/ticket)
o un mensaje, la IA extrae los datos, se confirma en el chat y se timbra vía Facturapi.
MVP fase 1 = un solo emisor por cuenta. Existe también un panel web admin (React).

## Stack (versiones exactas)
- **Frontend (panel admin):** React 18 + Vite + TypeScript strict + Tailwind CSS v3 + shadcn/ui
- **Backend:** AWS Lambda (Node.js 20 / TypeScript) + API Gateway (HTTP API)
- **BD:** AWS RDS Aurora PostgreSQL (cliente: `pg` o Drizzle ORM)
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

## Convenciones de código
- Tablas en BD: minúsculas, plural, snake_case (`invoice_items`, no `InvoiceItems`)
- Componentes React: PascalCase (`InvoiceCard.tsx`)
- Funciones y variables: camelCase
- Tipos TypeScript: en `packages/shared/src/types.ts`, NUNCA inline ni duplicados
- Lógica de acceso a BD: en `apps/api/src/lib/[entidad].ts`, nunca en el handler directo
- Un handler Lambda = una responsabilidad

## Reglas de BD
- Toda tabla tiene `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`, `created_at`, `updated_at`
- NUNCA almacenar datos calculables (totales que se derivan, conteos, estatus derivables)
  — excepción: snapshots fiscales (`invoices.total`) que Facturapi regresa al timbrar SÍ se guardan
- FK siempre en el lado "muchos"
- m:n siempre con tabla intermedia
- **Scoping por usuario:** toda query filtra por `user_id` extraído del JWT verificado de Clerk.
  (Postgres RLS queda como hardening de v2 — ver `_exclusions.md`.)
- El balance de créditos es derivable de `credit_transactions`; `credit_packages.credits_remaining`
  es cache. La fuente de verdad es el ledger.

## Reglas de secretos (crítico — app fiscal)
- CSD del emisor (.cer/.key/password) → S3 + Secrets Manager. La BD solo guarda los ARN
  en `user_credentials_ref`. NUNCA el binario ni el password en columnas.
- API keys de Facturapi, WhatsApp, Stripe, Gemini, Anthropic → Secrets Manager a nivel app.
- En local, usar `.env.local` (en `.gitignore`); en AWS, leer de Secrets Manager.

## Reglas de integraciones
- **Idempotencia:** todo webhook entrante (WhatsApp, Stripe) se registra en `webhook_events`
  por `external_event_id` (UNIQUE) ANTES de procesar. Si ya existe, se ignora.
- **AI Router:** el código NUNCA llama a Gemini/Anthropic directo. Todo pasa por
  `apps/api/src/lib/ai/router.ts`, que decide proveedor por tarea y registra modelo + costo.
- **Auth abstraída:** el panel NUNCA llama a Clerk en 50 lugares; usa un módulo `lib/auth/`.

## Manejo de errores
- Siempre `try/catch`; nunca silenciar errores
- Un timbrado fallido de Facturapi se guarda con su mensaje de error, no se pierde
- Errores de cara al usuario (WhatsApp/panel) son legibles, no stack traces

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
