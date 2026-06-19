# Phase 01: Onboarding fiscal del emisor

## Objetivo
El emisor sube su Constancia de Situación Fiscal, la IA extrae sus datos fiscales, y se guarda su perfil fiscal + referencias del CSD en Secrets Manager. Ya puede emitir (datos listos para timbrar).

## Stack y contexto
- Panel React (subida de archivo) + Lambda + AI Router (primer uso) + S3 + Secrets Manager
- Facturapi: crear la organización emisora con sus certificados
- Lo que debe existir antes: Phase 00c

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `apps/admin/src/pages/Onboarding.tsx` | nuevo | Wizard: subir CSF + CSD (.cer/.key/password) |
| `apps/api/src/functions/onboarding-extract.ts` | nuevo | Recibe CSF → AI Router → datos fiscales propuestos |
| `apps/api/src/functions/onboarding-save.ts` | nuevo | Guarda `user_fiscal_profiles` + sube CSD a S3/Secrets + crea org en Facturapi |
| `apps/api/src/lib/fiscalProfiles.ts` | nuevo | Acceso a BD de perfiles fiscales |
| `apps/api/src/lib/secrets.ts` | nuevo | Helper de Secrets Manager (guardar/leer ARN) |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `apps/admin/src/App.tsx` | Redirigir a onboarding si `users.onboarding_completed = false` |

## Lógica clave
- El CSD (.cer/.key/password) → S3 + Secrets Manager; en BD solo los ARN (`user_credentials_ref`).
- La extracción de la CSF usa `constancia_extractions` con `target_type = 'fiscal_profile'`.
- Registrar `ai_provider`/`ai_model`/`extraction_cost` de la extracción.
- Al completar, marcar `users.onboarding_completed = true`.

## NO construir en esta fase
- AI Router completo (aquí basta una llamada simple de extracción; el router formal es Phase 07)
- Clientes (→ Phase 02)
- Cualquier timbrado real (→ Phase 05)

## Sanity checks
- [ ] Subir una CSF real y ver los datos fiscales extraídos (RFC, razón social, régimen, CP)
- [ ] Corregir un campo mal extraído antes de guardar
- [ ] Tras guardar, `user_fiscal_profiles` tiene la fila y `user_credentials_ref` tiene ARN (no binarios)
- [ ] El .cer/.key NO está en la BD ni en logs
- [ ] La organización se creó en Facturapi (modo test)
- [ ] `onboarding_completed` queda en `true` y deja de redirigir

## Dependencias
Phase 00c. Requiere keys de Facturapi y de un proveedor de IA en Secrets Manager.

## Tiempo estimado
~3-4 horas de Claude Code
