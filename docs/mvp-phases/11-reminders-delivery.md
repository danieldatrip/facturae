# Phase 11: Entrega de facturas + recordatorios

## Objetivo
Registrar y rastrear el envío de cada factura (a quién, por qué canal, si llegó) y disparar recordatorios programados. Cierra los cabos sueltos operativos del flujo.

## Stack y contexto
- Lambda + EventBridge (cron de recordatorios) + WhatsApp/email + BD (`invoice_recipients`, `reminders`)
- Lo que debe existir antes: Phase 08

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/api/src/functions/cron-reminders.ts` | nuevo | Procesa `reminders` programados y los envía |
| `apps/api/src/lib/delivery.ts` | nuevo | Registra envíos en `invoice_recipients` y maneja reintentos |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/api/src/functions/whatsapp-process.ts` | Al timbrar, registrar `invoice_recipients` (canal whatsapp) |
| `apps/admin/src/pages/InvoiceDetail.tsx` | Botón "reenviar factura" + estado de entrega |
| `infra/template.yaml` | Regla EventBridge → `cron-reminders` |

## Lógica clave
- Cada vez que se envía una factura (WhatsApp o email), crear `invoice_recipients` con canal, destino, `sent_at`, status.
- `reminders` permite programar avisos (ej. recordar enviar, o seguimiento); el cron los recorre por `scheduled_for`.
- Reenvío manual desde el panel reutiliza `delivery.ts`.
- Si el envío falla, guardar `last_error_message` y permitir reintento sin crear otra factura.
- Registrar `external_message_id` cuando WhatsApp/email lo devuelva para rastrear entrega.

## NO construir en esta fase
- Recordatorios de cobranza complejos (post-MVP)
- Plantillas de email elaboradas (texto simple basta)

## Sanity checks
- [ ] Al timbrar por WhatsApp se crea `invoice_recipients` con `status = sent`
- [ ] Reenviar una factura desde el panel funciona y registra un nuevo envío
- [ ] Programar un reminder y verlo dispararse al llegar su `scheduled_for`
- [ ] Un envío fallido queda registrado con su status (no se pierde)
- [ ] Reintentar entrega no vuelve a timbrar ni consume crédito
- [ ] Scoping por `user_id`

## Dependencias
Phase 08.

## Tiempo estimado
~3 horas de Claude Code
