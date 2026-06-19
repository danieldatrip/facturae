# Phase 02: Clientes (receptores) en el panel

## Objetivo
El emisor puede ver, crear, editar y borrar (soft) sus clientes desde el panel, con validación de RFC contra el SAT vía Facturapi.

## Stack y contexto
- Panel React (CRUD) + Lambda + Facturapi (validación de datos fiscales del receptor)
- Lo que debe existir antes: Phase 00c (no requiere onboarding fiscal, pero conviene)

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/pages/Clients.tsx` | nuevo | Lista de clientes con búsqueda |
| `apps/admin/src/pages/ClientForm.tsx` | nuevo | Alta/edición de cliente |
| `apps/api/src/functions/clients.ts` | nuevo | CRUD handler (list/create/update/delete) |
| `apps/api/src/lib/clients.ts` | nuevo | Acceso a BD de clientes |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/components/Layout.tsx` | Agregar enlace a /clients |
| `apps/api/template.yaml` | Rutas `/clients` |

## Lógica clave
- Al crear/editar, validar RFC + régimen + CP con Facturapi (rechaza si no coincide con el SAT).
- `clients.source = 'manual'` cuando se crea desde el panel (después habrá `'whatsapp'`).
- Soft delete (`deleted_at`), nunca borrado físico.
- Toda query filtra por `user_id`.

## NO construir en esta fase
- Alta de cliente desde WhatsApp / extracción de PDF de cliente (→ Phase 08)
- Catálogo de productos (→ Phase 03)

## Sanity checks
- [ ] Crear un cliente con RFC válido → aparece en la lista
- [ ] Crear con RFC inválido → Facturapi lo rechaza con mensaje legible
- [ ] Editar un cliente y ver el cambio persistido tras refrescar
- [ ] Soft delete: desaparece de la lista pero sigue en BD con `deleted_at`
- [ ] No se ven clientes de otro `user_id` (probar con dos cuentas)
- [ ] Lista vacía muestra empty state, no crash

## Dependencias
Phase 00c. Facturapi configurado.

## Tiempo estimado
~2-3 horas de Claude Code
