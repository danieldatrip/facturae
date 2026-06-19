# Facturae

App de facturación CFDI 4.0 por WhatsApp. El emisor manda un PDF (constancia/ticket) o un
mensaje, la IA extrae los datos, se confirma en el chat y se timbra vía Facturapi. Existe
también un panel web admin (React) para gestionar clientes, catálogo, facturas y créditos.

**Estado:** en construcción (fase 1 / MVP). Un solo emisor por cuenta.
**Se desarrolla en:** VS Code + Claude Code. Repo: `danieldatrip/facturae` (GitHub).

## Reglas del proyecto (SIEMPRE aplican)
@docs/mvp-phases/_rules.md
@docs/mvp-phases/_exclusions.md

## Comandos
```bash
# Panel admin (apps/admin)
npm run dev --workspace apps/admin      # Vite dev server (localhost:5173)
npm run build --workspace apps/admin

# Backend (apps/api)
sam local start-api                     # API Gateway + Lambdas en local
sam build && sam deploy                 # deploy a AWS

# BD (packages/db)
# correr migraciones contra RDS — ver packages/db/README.md

# Calidad (antes de cerrar fase)
npm run lint
tsc --noEmit
```

## Mapa del repo
```
apps/admin/      React 18 + Vite + Tailwind + shadcn/ui (panel)
apps/api/        Lambdas: src/functions/* (handlers), src/lib/* (lógica)
packages/db/     migrations/NNN_*.sql + schema
packages/shared/ tipos TS compartidos (src/types.ts)
infra/           AWS SAM (template.yaml)
docs/            diseño + plan de fases (abajo)
```

## Documentos de diseño (referencia — leer cuando la fase lo requiera)
- `docs/design/context.md` — **el porqué del modelo** (leer esto primero para entender decisiones)
- `docs/design/erd.md` — el ERD completo (17 tablas, Eraser)
- `docs/design/architecture.md` — la arquitectura del sistema (Eraser)
- `docs/design/sequence-invoicing.md` — el flujo estrella PDF → factura (Eraser)

## Cómo construir (workflow de fases)
El plan vive en `docs/mvp-phases/`. **Implementar UNA fase por sesión, en orden.**
- Al iniciar una fase: leer `_rules.md` + el archivo `NN-*.md` de esa fase, e implementar SOLO eso.
- Al terminar: correr los sanity checks de la fase, hacer commit `feat: phase NN - [nombre]`.
- NO adelantarse a la siguiente fase aunque sobre contexto.

## Pendiente para después (no ahora)
- **Graphify** (`/graphify`): cuando exista código sustancial (~5-6 módulos), correr una vez
  para generar el grafo del codebase y referenciarlo aquí. Hoy no aplica (no hay código que mapear).
- **Obsidian:** abrir `docs/` como vault para la vista de grafo de los documentos de diseño.
