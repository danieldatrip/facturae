# Phase 03: Catálogo de productos/servicios

## Objetivo
El emisor mantiene su lista de ítems facturables frecuentes, cada uno con su clave SAT, buscada vía el catálogo de Facturapi (no se hospeda el catálogo SAT completo).

## Stack y contexto
- Panel React (CRUD + buscador de claves SAT) + Lambda + Facturapi (búsqueda de catálogos)
- Lo que debe existir antes: Phase 00c

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/pages/Catalog.tsx` | nuevo | Lista de ítems del catálogo |
| `apps/admin/src/pages/CatalogItemForm.tsx` | nuevo | Alta/edición con buscador de clave SAT |
| `apps/admin/src/components/SatKeySearch.tsx` | nuevo | Autocomplete que consulta claves SAT vía API |
| `apps/api/src/functions/catalog-items.ts` | nuevo | CRUD de `catalog_items` |
| `apps/api/src/functions/sat-search.ts` | nuevo | Proxy a la búsqueda de catálogos de Facturapi |
| `apps/api/src/lib/catalogItems.ts` | nuevo | Acceso a BD del catálogo |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/components/Layout.tsx` | Enlace a /catalog |
| `infra/template.yaml` | Rutas `/catalog-items`, `/sat-search` |

## Lógica clave
- El buscador de claves consulta Facturapi en vivo; NO se replica el catálogo de 55k claves en RDS.
- Debounce en frontend + cache corta en backend para búsquedas repetidas (reduce costo/latencia).
- `catalog_items` guarda la clave elegida (`sat_product_key`, `sat_unit_key`), `tax_object` (ObjetoImp) y `item_type` (product/service, solo para filtrar en el panel).
- `sat_key_validated_at` se setea al elegir la clave; si Facturapi la rechaza al timbrar (Phase 05), se maneja ese error.
- Soft delete con `deleted_at`; no borrar histórico usado por facturas.

## NO construir en esta fase
- Revalidación automática de claves por vigencia (ver `_exclusions.md`)
- Timbrado (→ Phase 05)

## Sanity checks
- [ ] Buscar "diseño" en el buscador devuelve claves SAT reales de Facturapi
- [ ] Repetir la misma búsqueda en pocos segundos usa cache/debounce y no dispara llamadas innecesarias
- [ ] Crear un ítem con su clave, unidad, precio y tax_object → aparece en la lista
- [ ] Editar precio y ver el cambio persistido
- [ ] Filtrar por tipo (producto/servicio) funciona
- [ ] Soft delete funciona
- [ ] Scoping por `user_id` respetado

## Dependencias
Phase 00c. Facturapi configurado.

## Tiempo estimado
~2-3 horas de Claude Code
