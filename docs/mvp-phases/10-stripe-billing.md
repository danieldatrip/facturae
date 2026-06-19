# Phase 10: Billing con Stripe

## Objetivo
El emisor puede suscribirse a un plan mensual o comprar paquetes de facturas; los pagos depositan créditos automáticamente en su balance. Cierra el modelo de monetización.

## Stack y contexto
- Stripe (Checkout + webhooks) + API Gateway + Lambda + ledger de créditos (Phase 04)
- Integración externa → va cerca del final para no bloquear el core
- Lo que debe existir antes: Phase 04 (ledger), idealmente todo el flujo core (05/08)

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/pages/Plans.tsx` | nuevo | Planes y paquetes disponibles + botón de compra |
| `apps/api/src/functions/stripe-checkout.ts` | nuevo | Crea sesión de Stripe Checkout |
| `apps/api/src/functions/stripe-webhook.ts` | nuevo | Recibe eventos de Stripe (idempotente vía `webhook_events`) |
| `apps/api/src/lib/stripe.ts` | nuevo | Wrapper de Stripe |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/pages/Billing.tsx` | Agregar acceso a comprar / gestionar suscripción |
| `apps/api/template.yaml` | Rutas `/stripe/checkout` y `/stripe/webhook` (pública) |
| `apps/api/src/lib/credits.ts` | Función `depositFromPayment()` que crea bucket desde un pago |
| `.env.local.example` | Keys de Stripe + webhook secret |

## Lógica clave
- Checkout para dos productos: suscripción (recurrente) y paquetes (pago único).
- `stripe-webhook`:
  - Registrar `webhook_events` por `external_event_id` (idempotencia) ANTES de procesar.
  - `payment_intent.succeeded` / `invoice.paid` → crear `payments` + `credit_packages` (bucket) + `credit_transactions` (depósito).
  - Suscripción renovada → nuevo bucket mensual con `source = 'subscription'` y `expires_at` según `plans.credits_expire_days`.
- Nunca confiar en el front para acreditar; los créditos solo se depositan vía webhook verificado.

## NO construir en esta fase
- Manejo de reembolsos / disputas (post-MVP)
- Prorrateos complejos de plan (usar planes simples del seed de Phase 04)

## Sanity checks
- [ ] Comprar un paquete en Stripe test → el webhook deposita los créditos y el balance sube
- [ ] Suscribirse → se crea `subscriptions` y el primer depósito mensual de créditos
- [ ] Reenviar un webhook duplicado de Stripe → se ignora (idempotencia)
- [ ] Un checkout incompleto NO acredita
- [ ] El historial en /billing muestra el pago y el depósito de créditos
- [ ] Timbrar tras comprar consume del bucket correcto

## Dependencias
Phase 04 (ledger). Stripe configurado en modo test.

## Tiempo estimado
~4 horas de Claude Code
