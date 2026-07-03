# Phase 04: Ledger de créditos (sin Stripe todavía)

## Objetivo
Existe el modelo de créditos completo (planes, buckets, ledger, balance) con la posibilidad de otorgar créditos manualmente, para que el timbrado (Phase 05) pueda consumirlos antes de cablear Stripe.

## Stack y contexto
- Panel React (muestra balance) + Lambda + BD
- Modelo Splice: buckets acumulables con `credits_remaining`, consumo FIFO por expiración
- Lo que debe existir antes: Phase 00c

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/pages/Billing.tsx` | nuevo | Muestra balance y movimientos (historial del ledger) |
| `apps/api/src/functions/credits-balance.ts` | nuevo | Devuelve balance disponible (suma de buckets vigentes) |
| `apps/api/src/functions/credits-grant.ts` | nuevo | Otorga créditos manualmente (admin/seed, para testing) |
| `apps/api/src/lib/credits.ts` | nuevo | Lógica del ledger: depositar, consumir (FIFO), calcular balance |
| `packages/db/seeds/plans.sql` | nuevo | Seed de planes (suscripción + paquetes 15/25) |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/components/Layout.tsx` | Enlace a /billing |
| `infra/template.yaml` | Rutas `/credits/*` |

## Lógica clave
- `credits.ts` expone `consumeCreditForInvoice(userId, invoiceId, attempt)`: resta del bucket que expira
  primero, escribe `credit_transactions` con `balance_after`, decrementa
  `credit_packages.credits_remaining` y usa
  `idempotency_key = consume:invoice:{invoiceId}:attempt:{stampingAttempts}`, donde `{stampingAttempts}`
  es el `attempt` (valor de `invoices.stamping_attempts`) de ESE intento de timbrado.
- También expone `refundCreditForInvoice(userId, invoiceId, attempt)` para revertir un consumo si Facturapi
  falla; usa `idempotency_key = refund:invoice:{invoiceId}:attempt:{stampingAttempts}` con el MISMO número
  de intento del consumo que revierte.
- El consumo y el reembolso se versionan por **intento de timbrado**, no por factura: ambos reciben el
  `attempt` y son no-op si su `idempotency_key` ya existe (UNIQUE en `credit_transactions(idempotency_key)`).
- **Invariante:** a lo sumo 1 crédito neto consumido por factura timbrada con éxito; cada intento es
  idempotente por separado; el refund revierte el consume del MISMO intento.
- El consumo usa transacción SQL + `SELECT ... FOR UPDATE` sobre buckets vigentes.
- El balance disponible se DERIVA de los buckets vigentes; `credit_transactions` es la auditoría
  inmutable del movimiento.
- `credits-grant` permite sembrar créditos sin pagar (solo para desarrollo / soporte).

## NO construir en esta fase
- Integración con Stripe (checkout, webhooks) → Phase 10
- Depósito automático mensual de suscripción → Phase 10
- Cualquier UI de compra de paquetes (→ Phase 10)

## Sanity checks
- [ ] Otorgar 25 créditos manualmente → balance muestra 25
- [ ] Consumir 1 crédito → balance 24, hay una fila en `credit_transactions` con `balance_after = 24`
- [ ] Reintentar `consumeCreditForInvoice` con el mismo invoice NO descuenta doble
- [ ] Reembolsar una factura fallida devuelve el crédito una sola vez
- [ ] Una factura `stamp_failed` que se corrige y se re-timbra consume de nuevo correctamente (no queda bloqueada, no hay doble cobro) porque la `idempotency_key` incluye el número de intento (`stamping_attempts` incrementado)
- [ ] Con dos buckets (uno que expira antes), el consumo resta primero del que expira antes
- [ ] El historial en /billing lista los movimientos en orden
- [ ] Bucket expirado no cuenta para el balance
- [ ] Scoping por `user_id`

## Dependencias
Phase 00c. Tablas de billing de Phase 00b.

## Tiempo estimado
~3 horas de Claude Code
