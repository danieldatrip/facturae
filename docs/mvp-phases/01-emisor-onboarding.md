# Phase 01: Onboarding fiscal del emisor

## Objetivo
El emisor sube su Constancia de Situación Fiscal, la IA extrae sus datos fiscales, y se crea
su perfil fiscal + organización en Facturapi. El CSD se usa temporalmente y NO se conserva
después del onboarding exitoso.

## Stack y contexto
- Panel React (subida de archivo) + Lambda + AI Router mínimo + S3 temporal + Secrets Manager
- Facturapi: crear la organización emisora con sus certificados
- Lo que debe existir antes: Phase 00d (cuentas externas + fixtures de prueba: CSF real, CSD de
  prueba, organización en Facturapi, Gemini key), Phase 00e (camino de timbrado ya validado contra
  el sandbox de Facturapi) y Phase 00c. El CSD/CSF/keys vienen de los fixtures de 00d — ya NO se
  recolectan en esta fase.

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/pages/Onboarding.tsx` | nuevo | Wizard: subir CSF + CSD (.cer/.key/password) |
| `apps/api/src/functions/onboarding-extract.ts` | nuevo | Recibe CSF → AI Router → datos fiscales propuestos |
| `apps/api/src/functions/onboarding-save.ts` | nuevo | Guarda `user_fiscal_profiles` + configura CSD en Facturapi + descarta CSD |
| `apps/api/src/lib/fiscalProfiles.ts` | nuevo | Acceso a BD de perfiles fiscales |
| `apps/api/src/lib/csdCertificates.ts` | nuevo | Metadata de CSD (`user_csd_certificates`) |
| `apps/api/src/lib/secrets.ts` | nuevo | Helper de Secrets Manager para API keys externas |
| `apps/api/src/lib/ai/router.ts` | nuevo | Interfaz mínima del router (`extract_document`) para no reescribir en Phase 07 |
| `apps/api/src/lib/ai/providers/gemini.ts` | nuevo | Cliente mínimo Gemini para CSF |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/App.tsx` | Redirigir a onboarding si `users.onboarding_completed = false` |

## Lógica clave
- El CSD (.cer/.key/password) se mantiene solo en memoria o S3 temporal cifrado durante el request/job.
- Tras subirlo a Facturapi y validar, borrar archivo temporal o dejar lifecycle corto.
- En BD guardar solo metadata en `user_csd_certificates`: serial, expiración, provider, status.
- La extracción de la CSF usa `constancia_extractions` con `target_type = 'fiscal_profile'`.
- Registrar `ai_provider`/`ai_model`/`extraction_cost` de la extracción.
- Al completar, marcar `users.onboarding_completed = true`.
- Guardar `facturapi_organization_id` y, si Facturapi requiere key por organización,
  `facturapi_api_key_secret_arn` en `user_fiscal_profiles`.

## NO construir en esta fase
- AI Router completo para todas las tareas (aquí solo interfaz mínima + Gemini)
- Clientes (→ Phase 02)
- Cualquier timbrado real (→ Phase 05)

## Sanity checks
- [x] Subir una CSF real y ver los datos fiscales extraídos (RFC, razón social, régimen, CP)
- [x] Corregir un campo mal extraído antes de guardar
- [x] Tras guardar, `user_fiscal_profiles` tiene la fila y `user_csd_certificates` tiene metadata
- [x] El .cer/.key/password NO está en la BD, Secrets Manager permanente ni logs
- [x] El objeto temporal de S3 se borra o tiene lifecycle corto confirmado
- [x] La organización se creó en Facturapi (modo test)
- [x] `onboarding_completed` queda en `true` y deja de redirigir
- [x] Se detectó un error de duplicación de organizaciones con mismo CSD y se corrigió.
- [x] Se detectó un error de incapacidad de lograr regresar al sign-up después de la redirección del onboarding y se corrigió.
- [x] Se detectó un error de incoherencia entre RFC de la CSF y del CSD y se corrigió.

## Dependencias
Phase 00d, Phase 00e y Phase 00c. Las keys de Facturapi y del proveedor de IA, la CSF real, el CSD
de prueba y la organización de Facturapi vienen de los fixtures de Phase 00d (en Secrets Manager).
El manejo de errores de Facturapi en esta fase reutiliza la taxonomía documentada en
`docs/design/facturapi-errors.md` (producida por Phase 00e), en lugar de inventar códigos nuevos.

## Tiempo estimado
~3-4 horas de Claude Code. El alta de cuentas externas y la preparación de fixtures (CSF, CSD de
prueba, organización de Facturapi, keys) ya NO cuenta aquí: se movió a Phase 00d.
