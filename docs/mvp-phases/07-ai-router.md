# Phase 07: AI Router (Gemini + Anthropic)

## Objetivo
Existe una capa de IA que rutea cada tarea al proveedor correcto: lectura de PDF a Gemini (barato), interpretación de intención a Anthropic, y registra modelo + costo de cada llamada.

## Stack y contexto
- Lambda + Gemini API (visión/OCR) + Anthropic API (razonamiento/chat) + Secrets Manager
- El código nunca llama a un proveedor directo: todo pasa por el router (regla del proyecto)
- Lo que debe existir antes: Phase 00c

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/api/src/lib/ai/router.ts` | nuevo | Decide proveedor por tarea; devuelve resultado + `{provider, model, cost}` |
| `apps/api/src/lib/ai/providers/gemini.ts` | nuevo | Cliente Gemini (extracción de documentos) |
| `apps/api/src/lib/ai/providers/anthropic.ts` | nuevo | Cliente Anthropic (intención + chat) |
| `apps/api/src/lib/ai/tasks.ts` | nuevo | Enum/config de tareas → proveedor (extract_document, interpret_intent, recap_memory) |
| `apps/api/src/functions/ai-extract-test.ts` | nuevo | Endpoint de prueba: sube un PDF, devuelve datos estructurados |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `.env.local.example` | Keys de Gemini y Anthropic |

## Lógica clave
- `router.run(task, input)` mapea la tarea a su proveedor vía `tasks.ts`.
- `extract_document` → Gemini (OCR + estructura contra un esquema JSON definido).
- `interpret_intent` → Anthropic (entender "factura para Sofía por diseño").
- Cada respuesta del router incluye `{ provider, model, cost }` para guardarlo aguas abajo.
- Si un proveedor falla, fallback configurable (no obligatorio en MVP).

## NO construir en esta fase
- El flujo completo de WhatsApp (→ Phase 08, que consume este router)
- La memoria/recap (→ Phase 09, que usa la tarea `recap_memory`)

## Sanity checks
- [ ] `ai-extract-test` con una CSF/ticket real devuelve JSON estructurado correcto
- [ ] La extracción usó Gemini (verificable en la respuesta `provider/model`)
- [ ] Una prueba de intención ("factura para Sofía, $5000 diseño") devuelve campos parseados vía Anthropic
- [ ] La respuesta incluye costo estimado de la llamada
- [ ] Cambiar el proveedor de una tarea en `tasks.ts` no requiere tocar el resto del código
- [ ] Las keys se leen de Secrets Manager, no hardcodeadas

## Dependencias
Phase 00c. Keys de Gemini y Anthropic en Secrets Manager.

## Tiempo estimado
~3 horas de Claude Code
