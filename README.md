# Facturae

MVP de facturacion CFDI 4.0 por WhatsApp, con panel admin en React y backend serverless en AWS SAM.

## Requisitos locales

- Node.js 24+ (actualmente probado con Node 25 local)
- npm
- Docker Desktop corriendo
- AWS SAM CLI

## Estructura

```text
apps/admin/       Panel React + Vite + Tailwind + shadcn/ui
apps/api/         Lambdas TypeScript
infra/            AWS SAM template
packages/db/      Migraciones PostgreSQL (Phase 00b)
packages/shared/  Tipos compartidos
docs/             Arquitectura y plan por fases
```

## Comandos

Instalar dependencias:

```bash
npm install
```

Levantar el panel admin:

```bash
npm run dev:admin
```

Compilar el panel admin:

```bash
npm run build:admin
```

Validar TypeScript en workspaces:

```bash
npm run typecheck
```

Validar lint:

```bash
npm run lint
```

Validar SAM:

```bash
sam validate -t infra/template.yaml
```

Levantar API local:

```bash
npm run dev:api
```

Probar health:

```bash
curl http://127.0.0.1:3000/health
```

Respuesta esperada:

```json
{"status":"ok"}
```

## Cuentas externas y fixtures

El MVP depende de cuentas en AWS, Facturapi, Clerk, Meta WhatsApp, Stripe, Google Gemini y
Anthropic. La guia de alta de cada una y donde va cada llave esta en
[docs/setup/external-accounts.md](docs/setup/external-accounts.md).

- Las llaves de sandbox/test van en `.env.local` (gitignored); la plantilla es `.env.local.example`.
- Las llaves reales (live) van en AWS Secrets Manager, nunca en el repo.
- El material fiscal de prueba (CSF, CSD de prueba, tickets) vive en `fixtures/` (gitignored,
  solo local); su inventario esta en la misma guia.

## Notas

- `infra/template.yaml` es la unica fuente de infraestructura.
- No guardar secretos reales en el repo.
- Phase 00a solo crea estructura base; schema de BD, auth y negocio empiezan en fases posteriores.
