# Phase 07: AI Router (Gemini + Anthropic)

## Objetivo
Completar la capa de IA iniciada en Phase 01 para rutear cada tarea al proveedor correcto:
lectura de PDF a Gemini (barato), interpretación de intención a Anthropic, recap con modelo barato,
y registro de modelo + costo de cada llamada.

## Stack y contexto
- Lambda + Gemini API (visión/OCR) + Anthropic API (razonamiento/chat) + Secrets Manager
- El código nunca llama a un proveedor directo: todo pasa por el router (regla del proyecto)
- Lo que debe existir antes: Phase 00c

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/api/src/lib/ai/router.ts` | modificar | Decide proveedor por tarea; devuelve resultado + `{provider, model, cost}` |
| `apps/api/src/lib/ai/providers/gemini.ts` | modificar | Cliente Gemini (extracción de documentos) |
| `apps/api/src/lib/ai/providers/anthropic.ts` | nuevo | Cliente Anthropic (intención + chat) |
| `apps/api/src/lib/ai/tasks.ts` | nuevo | Enum/config de tareas → proveedor (extract_document, interpret_intent, recap_memory) |
| `apps/api/src/functions/ai-extract-test.ts` | nuevo | Endpoint de prueba: sube un PDF, devuelve datos estructurados |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `.env.local.example` | Keys de Gemini y Anthropic |

> **Nota (schema):** las columnas de telemetría de IA (`task_type`, `ai_provider`, `ai_model`,
> `tokens_in`, `tokens_out`, `extraction_cost`, `confidence_score`, `input_doc_shape_hash`) NO se
> agregan en esta fase con un `ALTER TABLE`: pertenecen al schema y deben venir desde la migración
> `006_ops_audit.sql` de Phase 00b. El contrato de columnas de 00b (schema-freeze) DEBE incluirlas
> en `constancia_extractions`; esta fase solo las escribe, no las crea (backfill imposible).

## Lógica clave
- `router.run(task, input)` mapea la tarea a su proveedor vía `tasks.ts`.
- `extract_document` → Gemini (OCR + estructura contra un esquema JSON definido).
- `interpret_intent` → Anthropic (entender "factura para Sofía por diseño").
- `recap_memory` → modelo barato configurable; no usar modelo caro salvo mala calidad medida.
- Cada respuesta del router incluye `{ provider, model, cost }` para guardarlo aguas abajo.
- La telemetría de cada llamada NO se limita a `{ provider, model, cost }`: el router devuelve
  `{ provider, model, cost, tokensIn, tokensOut, confidenceScore, taskType }` y el llamador aguas
  abajo persiste TODO en la misma operación que guarda la extracción.
- Estas columnas viven en `constancia_extractions` (la fila ya existe por extracción; el router
  escribe sus columnas al devolver resultado): `task_type` (`extract_document` | `interpret_intent`
  | `recap_memory`), `ai_provider` (`gemini` | `anthropic`), `ai_model`, `tokens_in`, `tokens_out`,
  `extraction_cost numeric(12,6)` (precisión fina, USD), `confidence_score numeric(5,4)` y
  `input_doc_shape_hash` (hash del "shape" del documento: tipo + tamaño + huella estructural,
  SIN datos fiscales — para agrupar/comparar calidad por tipo de documento sin guardar el contenido).
- Estas columnas DEBEN EXISTIR DESDE EL INICIO (migración `006_ops_audit.sql` en Phase 00b): NO hay
  forma de backfillear el costo/uso/confianza de una llamada pasada, así que no se pueden agregar después.
- `input_doc_shape_hash` se calcula sobre metadatos/estructura del documento, nunca sobre RFC/montos/
  nombres (logs sin datos fiscales).
- Si la respuesta de IA es inválida, igual se registra la fila con el error y el costo incurrido;
  no se pierde la telemetría.
- Si un proveedor falla, fallback configurable (no obligatorio en MVP).
- Todo prompt de extracción debe pedir JSON estricto y validar con schema en código antes de confiar.
- Si `confidence_score` está bajo, pedir confirmación/corrección en UI/chat en vez de timbrar.

## NO construir en esta fase
- El flujo completo de WhatsApp (→ Phase 08, que consume este router)
- La memoria/recap (→ Phase 09, que usa la tarea `recap_memory`)

## Sanity checks
- [ ] `ai-extract-test` con una CSF/ticket real devuelve JSON estructurado correcto
- [ ] La extracción usó Gemini (verificable en la respuesta `provider/model`)
- [ ] Una prueba de intención ("factura para Sofía, $5000 diseño") devuelve campos parseados vía Anthropic
- [ ] La respuesta incluye costo estimado de la llamada
- [ ] Cada llamada del router deja un registro con `task_type` + `tokens_in`/`tokens_out` +
      `confidence_score` + hash del documento (`input_doc_shape_hash`), verificable en
      `constancia_extractions`
- [ ] Cambiar el proveedor de una tarea en `tasks.ts` no requiere tocar el resto del código
- [ ] Las keys se leen de Secrets Manager, no hardcodeadas
- [ ] Una respuesta de IA con JSON inválido no rompe el flujo; queda error legible

## Dependencias
Phase 00c. Keys de Gemini y Anthropic en Secrets Manager.

## Tiempo estimado
~3 horas de Claude Code
