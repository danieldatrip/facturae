# Facturapi — taxonomía REAL de errores observados (Phase 00e)

Errores capturados VERBATIM contra el **sandbox** de Facturapi (modo test, `sk_test_...`) el
2026-07-05, usando `apps/api/scripts/smoke-stamp.ts`. Todos los datos son de prueba (receptor
genérico del quickstart); no hay RFC ni montos reales.

Propósito: que las fases 05 (timbrado real) y 08 (manejo de errores en WhatsApp) traduzcan estas
respuestas a `invoices.last_error_code` / `last_error_message` / `last_error_at` y a mensajes
legibles para el emisor, sin adivinar el formato.

## Referencia: cómo se ve el ÉXITO

`POST /v2/invoices` con payload mínimo (receptor de prueba, 1 concepto con `product_key`
`84111506`, `unit_key` `E48`, precio 100.00 sin IVA incluido + IVA 16% trasladado):

- HTTP 2xx, JSON con `"uuid"` (folio fiscal), `"status": "valid"`, `"livemode": false`,
  `"folio_number"`, `"series"`, `"total"` (116 = 100 + 16% IVA).
- UUID fiscal obtenido en la corrida de referencia: `3439ef3e-96c5-4948-9348-b554ddc215f2`.
- XML (`GET /v2/invoices/{id}/xml`) trae `Version="4.0"`, `TipoDeComprobante="I"` y el
  `TimbreFiscalDigital` 1.1 con el mismo UUID; PDF (`.../pdf`) es la representación impresa con
  sellos, QR y leyenda "modo de pruebas".

## Forma general del error

Todos los errores observados regresan **HTTP 400** con un cuerpo JSON de esta forma:

| Campo | Contenido |
|---|---|
| `message` | Mensaje principal, legible (a veces en español, a veces en inglés) |
| `status` | Repite el código HTTP (400) |
| `code` | Código de máquina del error — **candidato directo a `last_error_code`** |
| `errors[]` | (Solo en errores de validación de schema) lista de violaciones: `code`, `message`, `path`, `location` |
| `path` | Campo del payload que causó el rechazo (ej. `tax_id`, `product_key`, `use`) |
| `location` | Dónde vive el campo (`body`) |
| `ok` | `false` |

`code` observados: `invalid_request` (validación de schema/formato, con `errors[]` anidado) y
`product_key_not_found` (lookup de catálogo SAT, sin `errors[]`).

---

## Caso 1 — RFC del receptor malformado

Payload: `customer.tax_id = "XXX!!!000AAA"` (resto igual al caso feliz).

**HTTP 400** — cuerpo verbatim:

```json
{"message":"El campo \"tax_id\" es obligatorio y debe ser un RFC válido","status":400,"code":"invalid_request","errors":[{"code":"invalid_format","message":"El campo \"tax_id\" es obligatorio y debe ser un RFC válido","path":"tax_id","location":"body"}],"location":"body","path":"tax_id","ok":false}
```

Lectura: `code=invalid_request` + `errors[0].code=invalid_format` + `path=tax_id`. Facturapi
valida el FORMATO del RFC antes de intentar timbrar; el `message` ya viene en español y es
utilizable casi tal cual de cara al emisor.

## Caso 2 — `product_key` (ClaveProdServ) inexistente

Payload: `items[0].product.product_key = "99999999"`.

**HTTP 400** — cuerpo verbatim:

```json
{"message":"Couldn't find product_key \"99999999\"","status":400,"code":"product_key_not_found","path":"product_key","ok":false}
```

Lectura: código específico `product_key_not_found`, SIN arreglo `errors[]` y con `message` en
inglés — no mostrar crudo al emisor; traducir en la capa de mensajes (Phase 08). Este es el
rechazo que la validación de catálogo (Phase 03) debe prevenir aguas arriba.

## Caso 3 — uso CFDI fuera del catálogo del SAT

Payload: `use = "Z99"`.

**HTTP 400** — cuerpo verbatim:

```json
{"message":"\"use\" must be one of [G01, G02, G03, I01, I02, I03, I04, I05, I06, I07, I08, D01, D02, D03, D04, D05, D06, D07, D08, D09, D10, S01, CP01, CN01, P01, null]","status":400,"code":"invalid_request","errors":[{"code":"not_allowed","message":"\"use\" must be one of [G01, G02, G03, I01, I02, I03, I04, I05, I06, I07, I08, D01, D02, D03, D04, D05, D06, D07, D08, D09, D10, S01, CP01, CN01, P01, null]","path":"use","location":"body"}],"location":"body","path":"use","ok":false}
```

Lectura: `errors[0].code=not_allowed` — Facturapi valida `use` contra el enum del catálogo
c_UsoCFDI a nivel schema. De paso, la lista del mensaje ES el catálogo vigente de usos.

## Hallazgo clave — el sandbox NO valida la matriz régimen ⇄ uso CFDI

Se intentó forzar el "rechazo típico de CFDI 4.0" por incompatibilidad régimen/uso y el sandbox
**timbró ambos casos** en lugar de rechazarlos:

| Intento | Resultado en sandbox |
|---|---|
| Receptor régimen `601` (moral) + `use = "D01"` (uso de persona física) | ✅ timbró — uuid `45cdc67e-646c-4fd4-a2e6-ed7ea5b2b396` |
| Receptor régimen `616` (sin obligaciones fiscales, solo admite `S01`) + `use = "G03"` | ✅ timbró — uuid `4b09cb1c-25ba-450b-b0a3-4c21fab04aea` |

Implicaciones para fases 05/08:

1. **No confiar en el sandbox para reproducir rechazos de matriz régimen/uso**: en live mode el
   PAC/SAT sí aplican esa matriz (errores tipo CFDI40xxx), así que llegarán errores de timbrado
   con formas NO catalogadas aquí. El manejo de `stamp_failed` debe ser genérico: persistir
   `code` + `message` verbatim aunque el código sea desconocido.
2. Si se quiere prevenir el rechazo en producción, la validación régimen⇄uso debe hacerse en
   NUESTRA capa (o vía catálogos de Facturapi) antes de mandar a timbrar; el schema de Facturapi
   solo valida que `use` exista en el catálogo, no su compatibilidad con el régimen del receptor.
3. Los dos CFDI de arriba quedaron timbrados en el sandbox (sin validez fiscal); se pueden
   cancelar desde el dashboard de test si estorban.

## Casos NO cubiertos aún

- **Error de CSD**: el sandbox usa CSD precargado de prueba; no se pudo provocar un error de
  certificado (opcional según la fase). Se documentará cuando el onboarding real (Phase 01) lo exponga.
- **Clave SAT fuera de vigencia** (distinta a inexistente): requiere una clave real caducada;
  el código de error probablemente difiera de `product_key_not_found`.
- Errores de red/timeout/5xx de Facturapi: manejar con reintentos idempotentes (Phase 05).
