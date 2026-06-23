# Phase 09: Memoria del emisor + cron de recap

## Objetivo
Un cron periódico resume la conversación en un MD por usuario (clientes conocidos, conceptos frecuentes) y archiva mensajes viejos, para que el emisor pueda decir "factura para Juanito" sin releer todo el historial (ahorro de tokens).

## Stack y contexto
- EventBridge (cron) + Lambda + AI Router (tarea `recap_memory`) + BD (`user_memory`, `messages`)
- Lo que debe existir antes: Phases 07, 08

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/api/src/functions/cron-recap-memory.ts` | nuevo | Lambda disparada por EventBridge; regenera `user_memory` por usuario |
| `apps/api/src/lib/memory.ts` | nuevo | Construye/lee el recap; marca `messages.archived` |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `infra/template.yaml` | Regla de EventBridge (schedule) → `cron-recap-memory` |
| `apps/api/src/lib/conversation/buildDraft.ts` | Cargar `user_memory` al inicio para matchear clientes por nombre |

## Lógica clave
- El cron recorre usuarios con mensajes nuevos desde `last_recap_at`.
- AI Router (`recap_memory`, modelo barato) genera el `summary_md` + `known_clients` + `frequent_products`.
- Guardar en `user_memory` (1:1 por usuario), actualizar `last_recap_at` y `messages_processed`.
- Marcar `messages.archived = true` para los ya resumidos (no se borran del usuario, solo se sacan del contexto de IA).
- En el flujo de Phase 08, cargar `user_memory` permite resolver "Juanito" → cliente sin releer todo.
- Limitar mensajes por corrida y costo máximo por usuario; si se excede, continuar en la siguiente corrida.
- No resumir mensajes sin `user_id` hasta que el número quede ligado a un emisor.

## NO construir en esta fase
- Borrado físico de mensajes (solo `archived`)
- UI de la memoria en el panel (opcional, post-MVP)

## Sanity checks
- [ ] Disparar el cron manualmente genera/actualiza `user_memory` con un MD coherente
- [ ] `known_clients` incluye los clientes facturados en la conversación
- [ ] Tras el recap, los mensajes viejos quedan `archived = true`
- [ ] Decir "factura para [nombre conocido]" en WhatsApp resuelve al cliente sin mandar el PDF de nuevo
- [ ] El recap usó un modelo barato (verificable en logs de costo)
- [ ] Un usuario sin mensajes nuevos no se reprocesa
- [ ] Un lote grande se procesa por partes y no excede el presupuesto configurado

## Dependencias
Phases 07, 08.

## Tiempo estimado
~3 horas de Claude Code
