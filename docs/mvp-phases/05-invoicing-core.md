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
| `apps/api/src/lib/invoiceState.ts` | nuevo | Transiciones permitidas y errores recuperables |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/components/Layout.tsx` | Enlace a /invoices |
| `infra/template.yaml` | Rutas `/invoices/*` |

## Lógica clave (flujo de timbrado — reutilizable por WhatsApp después)
1. Crear `invoice` con `status = 'draft'` + `invoice_items` + `idempotency_key`.
2. Verificar balance de créditos; si no hay, error legible y NO timbrar.
3. En transacción SQL: pasar a `status = 'stamping'`, incrementar `stamping_attempts` y consumir
   crédito idempotente para esa factura.
4. Llamar Facturapi para timbrar → obtener `uuid_fiscal`, XML, PDF.
5. Guardar XML/PDF en S3; en BD solo las referencias.
6. `invoice.status = 'stamped'`, guardar snapshots de totales que devuelve Facturapi.
7. Si Facturapi rechaza (clave fuera de vigencia, RFC, etc.) → `status = 'stamp_failed'`,
   guardar `last_error_*` y reembolsar crédito idempotente.
8. Si Facturapi timbra pero falla S3 o entrega → la factura sigue `stamped`; se registra error
   operativo recuperable y NO se vuelve a timbrar.

## NO construir en esta fase
- Flujo por WhatsApp (→ Phase 08)
- Envío de la factura al cliente por email/WhatsApp (→ Phase 11)
- Cancelación (ver `_exclusions.md`)

## Sanity checks
- [ ] Crear y timbrar una factura en modo test → aparece con `status = stamped` y UUID
- [ ] Descargar XML y PDF desde el detalle (vienen de S3)
- [ ] El balance de créditos bajó en 1
- [ ] Intentar timbrar sin créditos → error claro, no se crea factura timbrada
- [ ] Forzar un error de Facturapi (clave inválida) → se guarda el error y el crédito se reembolsa
- [ ] Reintentar una factura ya `stamped` NO llama de nuevo a Facturapi
- [ ] Reintentar una factura `stamp_failed` usa la misma factura/draft corregido, no crea duplicados invisibles
- [ ] Refrescar y ver la factura persistida

## Dependencias
Phases 01–04. Es la fase que prueba el corazón del producto.

## Tiempo estimado
~4 horas de Claude Code
