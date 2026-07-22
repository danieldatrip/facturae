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
3. En transacción SQL: pasar a `status = 'stamping'`, incrementar `stamping_attempts` ANTES del
   intento (arranca en 0) y consumir crédito idempotente versionado por intento.
4. Llamar Facturapi para timbrar → obtener `uuid_fiscal`, XML, PDF.
5. Guardar XML/PDF en S3; en BD solo las referencias.
6. `invoice.status = 'stamped'`, guardar snapshots de totales que devuelve Facturapi.
7. Si Facturapi rechaza (clave fuera de vigencia, RFC, etc.) → `status = 'stamp_failed'`,
   guardar `last_error_*` y reembolsar crédito idempotente del MISMO intento.
8. Si Facturapi timbra pero falla S3 o entrega → la factura sigue `stamped`; se registra error
   operativo recuperable y NO se vuelve a timbrar.

### Orquestación canónica en `lib/invoices.ts` (channel-agnostic — OBLIGATORIO)
- TODA la orquestación de timbrado (pasos 1–8) vive en una función de `apps/api/src/lib/invoices.ts`
  que es **agnóstica al canal**: NO recibe ni devuelve el evento de API Gateway, no toca `req`/`res`
  ni el shape del request HTTP. Recibe argumentos planos (p. ej. `userId`, `invoiceId`/payload de
  draft) y devuelve un resultado plano.
- Esta MISMA función se invoca DOS veces a lo largo del producto: desde el handler HTTP de esta fase
  (`invoices-create.ts`) Y desde el SQS worker de Phase 08 (flujo WhatsApp). El handler y el worker
  SOLO adaptan I/O (parsear/validar entrada, serializar salida, mapear errores a su canal); la lógica
  de negocio NO se duplica ni se reescribe en Phase 08.
- Garantía de reuso: si la orquestación quedara acoplada al evento de API Gateway, Phase 08 tendría
  que re-implementarla — esto está PROHIBIDO. `invoices.ts` debe poder importarse desde un worker sin
  arrastrar nada de API Gateway.

### Idempotencia de consumo/reembolso de crédito (versionada por intento)
- El consumo y el reembolso de crédito se versionan por **intento de timbrado**, no por factura. El
  número de intento es `invoices.stamping_attempts` (entero, arranca en 0, se incrementa ANTES de cada
  intento dentro de la misma transacción SQL que mueve a `status = 'stamping'`).
- Formatos canónicos de `credit_transactions.idempotency_key` (usar textualmente):
  - Consumo:  `consume:invoice:{invoiceId}:attempt:{stampingAttempts}`
  - Reembolso: `refund:invoice:{invoiceId}:attempt:{stampingAttempts}`
- El reembolso usa el MISMO número de intento del consumo que revierte.
- Invariante: a lo sumo 1 crédito neto consumido por factura timbrada con éxito; cada intento es
  idempotente por separado; el refund revierte el consume del MISMO intento.
- `consumeCreditForInvoice(userId, invoiceId, attempt)` y `refundCreditForInvoice(userId, invoiceId,
  attempt)` reciben el `attempt`; ambas son no-op si su `idempotency_key` ya existe en
  `credit_transactions` (UNIQUE en `credit_transactions(idempotency_key)`).
- Re-timbrar un `stamp_failed` corregido incrementa `stamping_attempts`, así el nuevo consumo tiene una
  key distinta del intento previo (que ya fue reembolsado) — ni doble cobro ni bloqueo erróneo.
  Reintentar el MISMO intento es idempotente: la key colisiona y no descuenta/devuelve doble.

### Corrección de montos CFDI
- Todo cálculo fiscal (subtotal, IVA 16%, retenciones de ISR/IVA, total) se hace con aritmética
  `numeric`, NUNCA `float`; tasas en `numeric(5,4)`, montos en `numeric(12,2)`.
- Redondeo a 2 decimales (centavos de peso) por concepto/línea antes de sumar, siguiendo las reglas de
  redondeo del SAT; no se redondea solo el gran total.
- Facturapi es la autoridad del cálculo timbrado: tras timbrar, se RECONCILIAN los totales que Facturapi
  DEVUELVE contra los enviados. Si difieren más allá de la tolerancia de centavos, NO se marca `stamped`;
  se guarda como error recuperable (`last_error_*`) y queda `stamp_failed`. Los snapshots que se persisten
  (`invoices.total`, etc.) son los DEVUELTOS por Facturapi.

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
- [ ] La orquestación de timbrado vive en `apps/api/src/lib/invoices.ts` y es channel-agnostic: se puede importar desde un worker (no está atada al shape del evento de API Gateway); el handler `invoices-create.ts` solo adapta I/O
- [ ] Los totales (subtotal, IVA, retenciones, total) calculados con `numeric` coinciden con los que devuelve Facturapi (dentro de tolerancia de centavos); si no concilian, NO se marca `stamped` (queda `stamp_failed` con `last_error_*`)

## Dependencias
Phases 01–04. Es la fase que prueba el corazón del producto.

## Tiempo estimado
~4 horas de Claude Code
