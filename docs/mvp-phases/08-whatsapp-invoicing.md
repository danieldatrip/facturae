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

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/api/src/functions/whatsapp-webhook.ts` | Enrutar mensajes a `whatsapp-process` en vez del eco |
| `apps/api/src/lib/invoices.ts` | Reutilizar el timbrado de Phase 05 desde este flujo |

## Lógica clave (el viaje completo)
1. Llega PDF + texto → guardar mensaje, cargar contexto de sesión.
2. AI Router: Gemini lee el PDF, Anthropic interpreta la intención + matchea cliente conocido.
3. Crear `invoice` (status=draft) + `constancia_extraction` (con provider/model/cost).
4. Responder en WhatsApp el resumen: "Facturar a [cliente] por [concepto], $[monto]. ¿Confirmas?"
5. Si "sí" → verificar créditos → timbrar (reusar Phase 05) → guardar XML/PDF → consumir crédito → enviar la factura.
6. Si correcciones → actualizar el draft y re-confirmar.
7. Si sin créditos → mensaje para comprar paquete (link llega en Phase 10).
8. Ligar `invoices.source_message_id` al mensaje que originó la factura.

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

## Dependencias
Phases 05, 06, 07. Es la fase que integra el MVP.

## Tiempo estimado
~4-5 horas de Claude Code
