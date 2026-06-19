# Phase 05: Timbrado core (desde el panel)

## Objetivo
El emisor puede crear una factura manualmente en el panel (eligiendo cliente + ítems), timbrarla vía Facturapi, guardar XML/PDF en S3 y consumir un crédito. Esto prueba TODO el pipeline de timbrado sin la complejidad de WhatsApp.

## Stack y contexto
- Panel React (formulario de factura) + Lambda + Facturapi (timbrado) + S3 + ledger de créditos
- Lo que debe existir antes: Phases 01, 02, 03, 04

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/pages/Invoices.tsx` | nuevo | Lista de facturas con estatus |
| `apps/admin/src/pages/InvoiceForm.tsx` | nuevo | Crear factura: cliente + líneas desde catálogo |
| `apps/admin/src/pages/InvoiceDetail.tsx` | nuevo | Detalle + descarga de XML/PDF |
| `apps/api/src/functions/invoices-create.ts` | nuevo | Crea draft, valida créditos, timbra, guarda XML/PDF, consume crédito |
| `apps/api/src/lib/invoices.ts` | nuevo | Acceso a BD + orquestación de timbrado |
| `apps/api/src/lib/facturapi.ts` | nuevo | Wrapper de Facturapi (timbrar, descargar XML/PDF) |
| `apps/api/src/lib/storage.ts` | nuevo | Wrapper de S3 (subir/firmar URL) |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/components/Layout.tsx` | Enlace a /invoices |
| `apps/api/template.yaml` | Rutas `/invoices/*` |

## Lógica clave (flujo de timbrado — reutilizable por WhatsApp después)
1. Crear `invoice` con `status = 'draft'` + `invoice_items`.
2. Verificar balance de créditos; si no hay, error legible y NO timbrar.
3. Llamar Facturapi para timbrar → obtener `uuid_fiscal`, XML, PDF.
4. Guardar XML/PDF en S3; en BD solo las referencias.
5. `invoice.status = 'stamped'`, guardar snapshots de totales que devuelve Facturapi.
6. `consumeCredit()` (Phase 04) dentro de la misma transacción lógica.
7. Si Facturapi rechaza (clave fuera de vigencia, RFC, etc.) → guardar error, NO consumir crédito.

## NO construir en esta fase
- Flujo por WhatsApp (→ Phase 08)
- Envío de la factura al cliente por email/WhatsApp (→ Phase 11)
- Cancelación (ver `_exclusions.md`)

## Sanity checks
- [ ] Crear y timbrar una factura en modo test → aparece con `status = stamped` y UUID
- [ ] Descargar XML y PDF desde el detalle (vienen de S3)
- [ ] El balance de créditos bajó en 1
- [ ] Intentar timbrar sin créditos → error claro, no se crea factura timbrada
- [ ] Forzar un error de Facturapi (clave inválida) → se guarda el error, no se consume crédito
- [ ] Refrescar y ver la factura persistida

## Dependencias
Phases 01–04. Es la fase que prueba el corazón del producto.

## Tiempo estimado
~4 horas de Claude Code
