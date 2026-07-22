# Phase 08: Facturación por WhatsApp (el flujo estrella)

## Objetivo
El emisor manda un PDF + mensaje por WhatsApp, la IA extrae los datos, el bot pide confirmación, el emisor responde "sí" y la factura se timbra y se le regresa. Este es el corazón del producto.

## Stack y contexto
- Junta todo: WhatsApp (Phase 06) + AI Router (Phase 07) + timbrado core (Phase 05) + créditos (Phase 04)
- Lo que debe existir antes: Phases 05, 06, 07

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/api/src/functions/whatsapp-process.ts` | nuevo | Orquesta el flujo conversacional de facturación |
| `apps/api/src/lib/conversation/stateMachine.ts` | nuevo | Estados: idle → extracting → awaiting_confirmation → stamping → done |
| `apps/api/src/lib/conversation/buildDraft.ts` | nuevo | De datos extraídos → `invoice` draft + matching de cliente/ítem |
| `apps/api/src/lib/conversation/confirmations.ts` | nuevo | Normaliza "sí", correcciones y cancelaciones |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/api/src/functions/whatsapp-worker.ts` | Enrutar mensajes a `whatsapp-process` en vez del eco |
| `apps/api/src/lib/invoices.ts` | Reutilizar el timbrado de Phase 05 desde este flujo |

## Lógica clave (el viaje completo)
1. Llega PDF + texto → guardar mensaje, cargar contexto de sesión.
2. AI Router: Gemini lee el PDF, Anthropic interpreta la intención + matchea cliente conocido.
3. Crear `invoice` (status=draft, `source_channel = whatsapp`) + `constancia_extraction`
   (con provider/model/cost).
4. Responder en WhatsApp el resumen: "Facturar a [cliente] por [concepto], $[monto]. ¿Confirmas?"
5. Guardar `pending_invoice_id` en `whatsapp_sessions`.
6. Si "sí" → verificar créditos → timbrar (reusar Phase 05) → guardar XML/PDF → enviar la factura.
7. Si correcciones → actualizar el draft y re-confirmar.
8. Si sin créditos → mensaje para comprar paquete (link llega en Phase 10).
9. Ligar `invoices.source_message_id` al mensaje que originó la factura.
10. Si llega otra solicitud mientras hay draft pendiente, pedir si desea cancelar/terminar la anterior.

**Lógica clave (serialización por sesión):**
- Todo el manejo de un mensaje entrante toma un lock pesimista sobre la fila de `whatsapp_sessions` del emisor: `SELECT ... FROM whatsapp_sessions WHERE id = $1 FOR UPDATE` al inicio de la transacción, sostenido hasta terminar de leer/mutar `pending_invoice_id` y el estado conversacional. SQS NO es FIFO: dos PDFs/mensajes casi simultáneos compiten por la misma fila; el lock los serializa para que no se pisen `pending_invoice_id` ni mezclen cliente/conceptos entre drafts. El segundo mensaje en entrar ve el estado ya actualizado (p. ej. draft pendiente) y aplica la regla del paso 10 ("draft en curso") en vez de crear uno paralelo.

**Lógica clave (idempotencia de crédito al reusar Phase 05):**
- El timbrado de este flujo reusa `consumeCreditForInvoice`/`refundCreditForInvoice` de Phase 05, que se versionan por **intento de timbrado** (`invoices.stamping_attempts`), no por factura. La `credit_transactions.idempotency_key` usa los formatos canónicos `consume:invoice:{invoiceId}:attempt:{stampingAttempts}` y `refund:invoice:{invoiceId}:attempt:{stampingAttempts}`. Confirmar "sí" sobre un draft, reintentar el MISMO intento o re-timbrar tras corregir un `stamp_failed` queda cubierto por esa idempotencia versionada (UNIQUE en `credit_transactions(idempotency_key)`): ni doble cobro ni bloqueo erróneo. Este flujo NO redefine la idempotencia; solo la consume.

## NO construir en esta fase
- Memoria persistente entre conversaciones (→ Phase 09; aquí el matching usa solo `clients` existentes)
- Recordatorios / reenvíos (→ Phase 11)
- Compra de créditos por Stripe (→ Phase 10)

## Sanity checks
- [ ] Mandar PDF + "factura para [cliente existente] por diseño $5000" → bot responde resumen correcto
- [ ] Responder "sí" → llega la factura timbrada (PDF/XML) por WhatsApp
- [ ] La factura aparece también en el panel (Phase 05) con su UUID
- [ ] Se consumió 1 crédito
- [ ] Corregir el monto en el chat antes de confirmar funciona
- [ ] Sin créditos → mensaje claro, no timbra
- [ ] `invoices.source_message_id` apunta al mensaje original
- [ ] Una confirmación tardía no timbra un draft cancelado o ya timbrado
- [ ] Dos PDFs seguidos no mezclan cliente/conceptos entre drafts
- [ ] Dos mensajes/PDFs casi simultáneos se procesan serializados (lock `FOR UPDATE` sobre la fila de `whatsapp_sessions`): no se doble-crean ni se intercalan drafts, no se sobrescribe `pending_invoice_id` de forma inconsistente, y el segundo aplica la regla de "draft en curso" (paso 10) en vez de crear uno paralelo

## Dependencias
Phases 05, 06, 07. Es la fase que integra el MVP.

## Tiempo estimado
~4-5 horas de Claude Code
