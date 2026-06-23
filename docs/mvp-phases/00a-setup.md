# Phase 00a: Setup del proyecto

## Objetivo
Monorepo inicializado, repo en GitHub, panel React y proyecto SAM corriendo en local sin errores,
con una estructura lista para crecer sin mover archivos después.

## Stack
- Monorepo con workspaces npm (`apps/admin`, `apps/api`, `packages/db`, `packages/shared`)
- `apps/admin`: React 18 + Vite + TypeScript + Tailwind v3 + shadcn/ui
- `apps/api`: AWS SAM + Lambda Node.js 20 + TypeScript
- `infra/template.yaml`: única fuente de IaC
- Git + GitHub

## Archivos a crear
| Archivo | Descripción |
|---|---|
| `package.json` (raíz) | Workspaces npm del monorepo |
| `README.md` | Setup, arquitectura, cómo correr cada workspace |
| `.gitignore` | Node, Vite, SAM, `.env.local`, `.aws-sam/` |
| `.env.local.example` | Variables necesarias documentadas, SIN valores reales |
| `apps/admin/` | App Vite + React + Tailwind + shadcn inicializada |
| `infra/template.yaml` | SAM mínimo con un Lambda `health` + API Gateway |
| `apps/api/src/functions/health.ts` | Handler que responde `{ status: "ok" }` |
| `packages/shared/src/types.ts` | Vacío con placeholder, listo para tipos |
| `packages/db/` | Carpeta base para migraciones y README |

## Comandos a ejecutar
```bash
mkdir facturae && cd facturae
npm init -y   # configurar "workspaces": ["apps/*","packages/*"]
# admin
npm create vite@latest apps/admin -- --template react-ts
# tailwind + shadcn en apps/admin
# api (SAM)
mkdir infra && touch infra/template.yaml   # o sam init y mover template aquí
git init && git branch -M main
gh repo create danieldatrip/facturae --private --source=. --remote=origin
```

## NO construir en esta fase
- Ninguna tabla de BD (→ Phase 00b)
- Auth (→ Phase 00c)
- Cualquier módulo de negocio

## Sanity checks
- [ ] `npm run dev` en `apps/admin` carga en `localhost:5173`
- [ ] `sam local start-api` responde `{ status: "ok" }` en `/health`
- [ ] `.env.local.example` documenta todas las variables (Clerk, RDS, Secrets, integraciones)
- [ ] El repo existe en GitHub y el primer push a `main` está hecho
- [ ] `tsc --noEmit` limpio en ambos workspaces
- [ ] No existe ningún `template.yaml` duplicado fuera de `infra/`

## Dependencias
Ninguna. Es la primera fase.

## Tiempo estimado
~45 min de Claude Code
