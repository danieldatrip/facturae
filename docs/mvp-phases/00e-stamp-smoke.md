# Phase 00e (la fase «00.5»): Smoke test de timbrado contra Facturapi sandbox

## Objetivo
Probar de punta a punta el ÚNICO riesgo mayor del producto ANTES de construir 20 tablas, auth y
panel: que un CFDI 4.0 de ingreso se pueda timbrar de verdad en el sandbox de Facturapi. Se timbra
UNA factura hardcodeada con la org de prueba creada en 00d y se documenta la taxonomía REAL de
errores de Facturapi (rechazos por clave/RFC/régimen/CSD) para que las fases 05 y 08 los manejen.
Es código DESECHABLE: sin BD, sin auth, sin panel, sin S3.

## Stack y contexto
- Script TS de un solo uso ejecutado con `tsx` (o `node` tras compilar) desde `apps/api`
- Facturapi sandbox (org de prueba + CSD de prueba de 00d) — el único proveedor que toca esta fase
- Lee la API key de Facturapi sandbox desde `.env.local` (NUNCA hardcodeada ni commiteada)
- Salida: UUID fiscal + XML/PDF descargados a disco local + catálogo de errores en `docs/design/`
- Lo que debe existir antes: Phase 00a (runtime TS, `.env.local`) y Phase 00d (cuenta + org de prueba
  de Facturapi, CSD de prueba subido, RFC/uso/régimen/claves SAT de prueba a mano)

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/api/scripts/smoke-stamp.ts` | nuevo (desechable) | Lee la key sandbox de `.env.local`, arma un payload mínimo de CFDI 4.0 ingreso (RFC/uso/régimen/clave SAT de prueba), timbra, imprime el UUID fiscal y descarga XML+PDF a disco local |
| `docs/design/facturapi-errors.md` | nuevo (artefacto de diseño) | Catálogo de los errores REALES observados de Facturapi: cuerpo exacto de la respuesta por caso (clave SAT fuera de vigencia, RFC inválido, régimen/uso incompatibles, CSD, etc.) para que 05/08 los traduzcan a `last_error_*` |
| `.env.local.example` | modificar (si falta) | Documentar `FACTURAPI_TEST_SECRET_KEY` sin valor real |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `.gitignore` | Ignorar los XML/PDF descargados por el script (p. ej. `apps/api/scripts/out/`) para no commitear datos fiscales de prueba |

## Lógica clave
- El script usa el SDK de Facturapi directo (o un wrapper mínimo inline). **Excepción consciente a la
  regla de wrappers/handlers:** es un script de un solo uso, FUERA del runtime de producción, no es
  handler ni lib; dejarlo anotado en un comentario al inicio del archivo. La regla de
  `apps/api/src/lib/facturapi.ts` aplica en Phase 05, no aquí.
- Payload mínimo de CFDI 4.0 ingreso hardcodeado: emisor = la org de prueba (su régimen fiscal),
  receptor con RFC/uso CFDI/régimen del receptor de prueba (sandbox acepta valores de prueba), 1
  concepto con `product_key`/`unit_key` SAT válidas, `precio` y cantidad, IVA 16% trasladado.
- Caso feliz: timbrar → imprimir el UUID fiscal (folio fiscal) en consola → descargar XML y PDF a
  `apps/api/scripts/out/` y confirmar que ambos archivos existen y pesan > 0.
- Forzar a propósito al menos 2-3 ERRORES y capturar el cuerpo de error EXACTO (status HTTP, `code`,
  `message`, `details`/lista de validación de Facturapi) y pegarlo VERBATIM en
  `docs/design/facturapi-errors.md`:
  - RFC del receptor inválido/mal formado.
  - `product_key` (clave SAT) inexistente o fuera de vigencia.
  - Combinación régimen fiscal / uso CFDI incompatible (rechazo típico de CFDI 4.0).
  - (Opcional) error de CSD si el sandbox lo expone con el certificado de prueba.
- Logs SIN datos fiscales reales: solo valores de prueba; el catálogo de errores guarda la FORMA del
  error, no RFC/montos de un emisor real.
- NADA toca la BD ni S3 productivo ni Secrets Manager: solo `.env.local` para la key y disco local
  para los archivos.

## NO construir en esta fase
- Ninguna tabla de BD ni migración (→ Phase 00b)
- Ningún endpoint, Lambda de producción ni ruta en `infra/template.yaml`
- Ninguna UI ni nada en `apps/admin`
- El wrapper real `apps/api/src/lib/facturapi.ts`, manejo de créditos, estados ni idempotencia (→ Phase 05)
- Este código se BORRA o se queda aislado en `apps/api/scripts/` y NO entra al flujo de la app

## Sanity checks
- [ ] `npx tsx apps/api/scripts/smoke-stamp.ts` imprime un UUID fiscal (folio fiscal, formato GUID) en consola y termina con código 0
- [ ] Tras correr, existen `apps/api/scripts/out/*.xml` y `apps/api/scripts/out/*.pdf` con tamaño > 0 (`ls -l apps/api/scripts/out/`)
- [ ] Forzar RFC del receptor inválido produce un error de Facturapi y su cuerpo exacto queda anotado en `docs/design/facturapi-errors.md`
- [ ] Forzar una `product_key` (clave SAT) inexistente produce un error y su cuerpo exacto queda anotado en `docs/design/facturapi-errors.md`
- [ ] Forzar régimen/uso incompatibles produce un error y su cuerpo exacto queda anotado en `docs/design/facturapi-errors.md`
- [ ] `docs/design/facturapi-errors.md` lista, por cada caso, status HTTP + `code` + `message` de Facturapi (verbatim), sin datos fiscales reales
- [ ] Ningún archivo de salida (XML/PDF) ni `.env.local` queda trackeado por git (`git status` limpio salvo el script y el doc)

## Dependencias
Phase 00a (runtime TS + `.env.local`) y Phase 00d (cuenta/org de Facturapi sandbox + CSD de prueba
subido + fixtures de RFC/uso/régimen/claves SAT de prueba).

## Orden de ejecución
Corre DESPUÉS de 00d y ANTES de 00b. Desriesga el camino fiscal antes de invertir en el schema, la
auth y el panel: si Facturapi no timbra el caso más simple en sandbox, el modelo de ~20 tablas no
importa todavía. El orden canónico es `00a → 00d → 00e → 00b → ...`.

## Tiempo estimado
~2-3 horas de Claude Code (la mayoría descubriendo el formato exacto del payload de Facturapi y
provocando/transcribiendo los errores reales)
