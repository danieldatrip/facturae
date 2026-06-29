# Phase 00c: Auth + shells de app

## Objetivo
Clerk autentica en el panel; las Lambdas verifican el JWT de Clerk; el panel tiene layout con navegación y una ruta protegida.

## Stack y contexto
- Clerk (React SDK en panel, verificación de JWT en Lambda)
- API Gateway HTTP API + Lambda authorizer
- Módulos de abstracción `lib/auth/` en ambos lados (regla del proyecto)
- Lo que debe existir antes: Phase 00b

## Archivos a crear
| Archivo | Descripción |
|---|---|
| `apps/admin/src/lib/auth/index.ts` | Wrapper de Clerk (el panel nunca llama a Clerk directo) |
| `apps/admin/src/App.tsx` | Router + `<ClerkProvider>` + rutas protegidas |
| `apps/admin/src/components/Layout.tsx` | Shell con nav lateral |
| `apps/admin/src/pages/SignIn.tsx` | Pantalla de login (componente de Clerk) |
| `apps/admin/src/pages/Dashboard.tsx` | Placeholder protegido |
| `apps/api/src/lib/auth/verifyToken.ts` | Verifica JWT de Clerk, devuelve `user_id` |
| `apps/api/src/lib/auth/withAuth.ts` | Wrapper de handler que inyecta `user_id` y rechaza sin sesión |
| `apps/api/src/functions/me.ts` | Endpoint `/me` protegido: devuelve el usuario actual |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `infra/template.yaml` | Agregar authorizer + ruta `/me` |
| `.env.local.example` | Agregar claves de Clerk (publishable + secret) |

## Lógica clave
- Al primer login, si no existe fila en `users` para ese `clerk_user_id`, crearla (upsert).
- `withAuth` extrae `user_id` del JWT y TODA query posterior filtra por él.
- Guardar `stripe_customer_id` vacío por ahora; se llena en Phase 10.
- `user_id` interno de BD es el identificador de negocio; `clerk_user_id` solo es identidad externa.

## NO construir en esta fase
- Onboarding fiscal del emisor (→ Phase 01)
- Cualquier CRUD de negocio
- Postgres RLS

## Sanity checks
- [x] Login con Clerk funciona en el panel
- [x] Logout funciona
- [x] Entrar a `/dashboard` sin sesión redirige a login
- [x] `GET /me` sin token → 401; con token válido → datos del usuario
- [x] Al primer login se crea automáticamente la fila en `users`
- [x] El panel usa solo `lib/auth/`, no importa Clerk en componentes sueltos

## Dependencias
Phase 00b completa (necesita la tabla `users`).

## Tiempo estimado
~3 horas de Claude Code
