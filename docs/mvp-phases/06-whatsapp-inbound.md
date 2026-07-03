# Phase 06: Plomería de WhatsApp (entrada/salida)

## Objetivo
El webhook de WhatsApp Cloud API recibe mensajes, valida el token/firma, registra eventos con
idempotencia, los encola en SQS y un worker puede responder. Probado con un simple eco.

## Stack y contexto
- Meta WhatsApp Cloud API + API Gateway + Lambda ingest + SQS + Lambda worker + BD
  (`messages`, `whatsapp_sessions`, `webhook_events`)
- Lo que debe existir antes: Phase 00c

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/api/src/functions/whatsapp-webhook.ts` | nuevo | Ingest: verificación (GET) + recepción (POST) + enqueue |
| `apps/api/src/functions/whatsapp-worker.ts` | nuevo | Procesa eventos desde SQS y hace eco |
| `apps/api/src/lib/whatsapp.ts` | nuevo | Wrapper: enviar mensaje, descargar media |
| `apps/api/src/lib/messages.ts` | nuevo | Acceso a BD de `messages` y `whatsapp_sessions` |
| `apps/api/src/lib/webhooks.ts` | nuevo | Idempotencia: registrar/checar `webhook_events` |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `infra/template.yaml` | Ruta pública `/whatsapp/webhook`, SQS queue y worker |
| `.env.local.example` | Token de WhatsApp, verify token, phone number id |

## Lógica clave
- GET de verificación responde el `hub.challenge` de Meta.
- POST: validar token/firma, registrar `webhook_events` por `(source, external_event_id)` ANTES
  de procesar; si ya existe, responder 200 sin encolar.
- Si es nuevo, encolar en SQS y responder rápido.
- Resolver/crear `whatsapp_sessions` por `phone_number`, ligar al `user_id` si el número coincide con un emisor.
- Guardar el mensaje entrante en `messages` (rol `user`), descargar media a S3 si hay PDF/imagen.
- Eco: responder el mismo texto para validar ida y vuelta.
- **Probar el webhook público en el inner loop:** exponer `sam local start-api` (puerto 3000) a
  internet con un túnel **ngrok** (`ngrok http 3000`) y registrar la URL HTTPS resultante como
  Callback URL del webhook en el panel de Meta; como alternativa válida cuando el túnel no aplique,
  desplegar a un stack de pruebas (`sam deploy`) y observar `sam logs` / CloudWatch. Ver la sección
  de entorno de desarrollo (dev loop) en `_rules.md`.

## NO construir en esta fase
- Extracción con IA (→ Phase 07)
- Timbrado desde WhatsApp (→ Phase 08)
- Memoria / recap (→ Phase 09)

## Sanity checks
- [ ] El túnel/exposición pública (ngrok → `sam local start-api`, o stack de pruebas desplegado)
      expone el webhook local y Meta lo valida (GET verify) contra esa URL
- [ ] Meta valida el webhook (GET con verify token pasa)
- [ ] Mandar un mensaje de WhatsApp al número → llega y se guarda en `messages`
- [ ] El bot responde el eco al WhatsApp del emisor
- [ ] Mandar un PDF → se descarga y guarda en S3, con `media_s3_reference` en el mensaje
- [ ] Reenviar el mismo evento (duplicado de Meta) → se ignora (idempotencia)
- [ ] Un número desconocido no truena (sesión sin `user_id` ligado)
- [ ] El POST público responde rápido aunque el worker tarde
- [ ] Si el worker falla, SQS reintenta sin duplicar `messages`

## Dependencias
Phase 00c. Cuenta de WhatsApp Business / Meta configurada con número de pruebas.

## Tiempo estimado
~3-4 horas de Claude Code
