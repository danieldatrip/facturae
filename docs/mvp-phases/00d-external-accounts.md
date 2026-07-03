# Phase 00d: Cuentas externas + fixtures de prueba

## Objetivo
Crear TODAS las cuentas de proveedores externos que las fases posteriores asumen como ya
existentes, dejar documentada cada credencial en `.env.local.example` (sin valores reales), y
reunir los fixtures de prueba (CSF, CSD de prueba, RFCs genéricos, ticket/PDF de ejemplo) en una
carpeta `fixtures/` ignorada por git. Es una fase de "darse de alta + juntar artefactos", casi sin
código: desriesga el camino fiscal y de integraciones ANTES de invertir en las ~20 tablas (00b), la
auth y el panel. Sin esto, cada fase posterior esconde estas dependencias dentro de su estimación de
tiempo (y la latencia de alta de Meta WhatsApp y Facturapi puede tardar un día o más).

## Stack y contexto
- No se construye software de negocio: se crean cuentas, se obtienen llaves y se juntan archivos de prueba.
- Las llaves de pruebas/sandbox van a `.env.local` (en `.gitignore`); las llaves reales van a
  Secrets Manager en cloud. NUNCA secretos reales en el repo ni en la BD.
- Los fixtures (CSF, CSD .cer/.key/password, tickets) son material fiscal sensible: viven solo en
  `fixtures/` ignorada por git, nunca se commitean.
- Lo que debe existir antes: Phase 00a (monorepo, `.env.local.example`, `.gitignore`, README ya creados).

## Cuentas externas a crear (cada una: qué llave da y a dónde va)

| Proveedor | Credenciales que entrega | Variable(s) en `.env.local` (local / sandbox) | Equivalente en cloud (Secrets Manager) |
|---|---|---|---|
| **AWS** | Cuenta + usuario IAM (o SSO) con perfil CLI; región | `AWS_REGION`, `AWS_PROFILE` | Credenciales del rol de deploy / Lambdas (no en BD) |
| **Facturapi** | Llave **test mode** (`sk_test_...`) y, al pasar a real, **live mode** (`sk_live_...`); organización emisora de prueba | `FACTURAPI_API_KEY` (test), `FACTURAPI_TEST_MODE=true` | `FACTURAPI_API_KEY_SECRET_ARN` apunta al secret con la llave real |
| **Google Gemini** | API key de Google AI Studio | `GEMINI_API_KEY` | `GEMINI_API_KEY_SECRET_ARN` |
| **Anthropic** | API key de la consola de Anthropic | `ANTHROPIC_API_KEY` | `ANTHROPIC_API_KEY_SECRET_ARN` |
| **Clerk** | Publishable key (`pk_test_...`), secret key (`sk_test_...`), JWT issuer/JWKS URL | `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER` | `CLERK_SECRET_KEY` en Secrets Manager (la publishable es pública) |
| **Meta WhatsApp Business** | Access token (temporal o permanente), verify token (lo inventa el dev), `phone_number_id`, app secret (para validar firma de webhook) | `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET` | `WHATSAPP_ACCESS_TOKEN_SECRET_ARN`, `WHATSAPP_APP_SECRET` en Secrets Manager; `WHATSAPP_VERIFY_TOKEN`/`WHATSAPP_PHONE_NUMBER_ID` como config |
| **Stripe** | Secret key de test (`sk_test_...`) y webhook signing secret (`whsec_...`) | `STRIPE_SECRET_KEY` (test), `STRIPE_WEBHOOK_SECRET` | `STRIPE_SECRET_KEY_SECRET_ARN`, `STRIPE_WEBHOOK_SECRET` en Secrets Manager |

> Nota WhatsApp: el `verify_token` lo inventa el dev (cadena aleatoria) y debe coincidir entre
> `.env.local` y lo que se registre como Callback URL en el panel de Meta. El `app secret` es lo que
> permite validar la firma `X-Hub-Signature-256` del webhook entrante (regla de firmas en `_rules.md`).
> Para probar el webhook en el inner loop se expone `sam local start-api` (puerto 3000) con `ngrok http 3000`
> y se registra la URL HTTPS como Callback URL; alternativa: desplegar a un stack de pruebas y leer `sam logs`.

## Fixtures de prueba a reunir (en `fixtures/`, gitignored)

| Fixture | Tipo | Descripción / cómo obtenerlo |
|---|---|---|
| `fixtures/csf-ejemplo.pdf` | CSF real o de muestra | Constancia de Situación Fiscal (PDF del SAT) para probar la extracción de Phase 01. Usar una CSF propia o una de muestra; nunca commitearla. |
| `fixtures/csd-test/*.cer`, `*.key`, `csd-password.txt` | Set de CSD de PRUEBA | Certificado de Sello Digital válido para sandbox. **El SAT/Facturapi publican CSD de prueba** para timbrar contra el ambiente de pruebas; descargarlos del portal de pruebas del SAT (CSD de prueba) o usar el set de prueba que documenta Facturapi en su sandbox. Esto desbloquea a un dev solo que aún no tiene el CSD de un RFC real en producción. |
| `fixtures/rfc-test.md` | Nota de RFCs de prueba | RFC emisor del sandbox (el de la org de prueba en Facturapi) + RFCs genéricos del SAT para receptor: `XAXX010101000` (público en general, nacional) y `XEXX010101000` (extranjero). Útiles como receptor por defecto en pruebas de Phase 02/05. |
| `fixtures/ticket-ejemplo.pdf` (o `.jpg`) | Ticket / PDF de ejemplo | Un ticket/recibo de compra de muestra para probar la extracción de conceptos por IA (Phase 07/08) sin depender de un PDF real cada vez. |
| `fixtures/README.md` | Nota interna | Lista qué hay en `fixtures/`, de dónde salió cada artefacto y recordatorio de que NADA aquí se commitea. |

## Archivos a crear
| Archivo | Tipo | Descripción |
|---|---|---|
| `fixtures/` | carpeta | Directorio local de fixtures, ignorado por git (los archivos reales los coloca el dev a mano) |
| `fixtures/README.md` | nuevo | Inventario de fixtures + de dónde salió cada uno + recordatorio "no commitear" |
| `fixtures/rfc-test.md` | nuevo | RFC emisor sandbox + RFCs genéricos del SAT (`XAXX010101000`, `XEXX010101000`) |
| `docs/setup/external-accounts.md` | nuevo | Guía paso a paso de alta de cada cuenta y dónde pegar cada llave (sin valores reales) |

## Archivos a modificar
| Archivo | Cambio |
|---|---|
| `.gitignore` | Agregar `fixtures/` (ignorar todo el directorio de fixtures sensibles) |
| `.env.local.example` | Documentar TODAS las variables: agregar las llaves directas de sandbox (`FACTURAPI_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `STRIPE_SECRET_KEY`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`) junto a las variantes `*_SECRET_ARN` ya presentes; dejar comentado qué es para local (sandbox) vs cloud (Secrets Manager) |
| `README.md` | Sección "Cuentas externas y fixtures" que apunte a `docs/setup/external-accounts.md` y explique que las llaves van en `.env.local` y los fixtures en `fixtures/` (ambos gitignored) |

## Lógica clave
- **Documentar, no hardcodear:** `.env.local.example` lista TODAS las variables con valores vacíos o de
  ejemplo; los valores reales viven solo en `.env.local` (gitignored) en local y en Secrets Manager en cloud.
- **Dos hogares por secreto:** sandbox/pruebas → `.env.local`; reales → Secrets Manager (los Lambdas los
  leen vía `apps/api/src/lib/secrets.ts`, regla de `_rules.md`). Las variables `*_SECRET_ARN` apuntan al
  secret en cloud; las llaves directas (`*_API_KEY`, `*_ACCESS_TOKEN`) son para el inner loop local.
- **Fixtures gitignored:** `fixtures/` entra en `.gitignore` ANTES de poner archivos dentro, para no
  commitear material fiscal por accidente. Solo `fixtures/README.md` y `fixtures/rfc-test.md` (texto sin
  datos sensibles) podrían versionarse si se desea; el default es ignorar todo el directorio.
- **CSD es material fiscal sensible:** el set `.cer/.key/password` se trata como secreto (regla de CSD en
  `_rules.md`): nunca al repo, nunca a logs. Se usa de forma temporal en pruebas/onboarding y no se conserva
  más de lo necesario.
- **WhatsApp verify token:** inventarlo aquí (cadena aleatoria) y dejarlo idéntico en `.env.local` y en el
  panel de Meta cuando se registre el webhook en fases posteriores.
- **Sin valores reales en el doc de setup:** `docs/setup/external-accounts.md` describe DÓNDE conseguir y
  DÓNDE pegar cada llave, nunca las llaves en sí.

## NO construir en esta fase
- Wrappers de proveedores (`apps/api/src/lib/facturapi.ts`, `stripe.ts`, `whatsapp.ts`, etc.) → llegan en sus fases.
- AI Router (`apps/api/src/lib/ai/router.ts`) → Phase 01 (mínimo) / Phase 07 (completo).
- Cualquier llamada real a Facturapi/Gemini/Stripe desde código (el smoke-stamp es 00e, no aquí).
- Tablas de BD o tipos (→ Phase 00b).
- Secrets Manager poblado en cloud (se hace al desplegar cada fase; aquí solo se documenta la ruta).
- Subir los fixtures a S3 o a cualquier servicio (viven solo en local).

## Sanity checks
- [ ] Cuenta AWS lista y perfil CLI configurado (`aws sts get-caller-identity` responde).
- [ ] Cuenta Facturapi creada, organización de prueba existente y llave **test mode** obtenida.
- [ ] API key de Google Gemini obtenida.
- [ ] API key de Anthropic obtenida.
- [ ] App de Clerk creada: publishable key, secret key y JWT issuer obtenidos.
- [ ] App de Meta WhatsApp Business creada: access token, `phone_number_id`, app secret obtenidos y verify token inventado.
- [ ] Cuenta Stripe en modo test: secret key y webhook signing secret obtenidos.
- [ ] `fixtures/` existe, contiene la CSF de ejemplo, el set de CSD de prueba, `rfc-test.md`, el ticket de ejemplo y su `README.md`.
- [ ] `fixtures/` está en `.gitignore` y `git status` NO muestra ningún archivo de `fixtures/` como rastreado.
- [ ] `.env.local.example` documenta TODAS las variables de todos los proveedores (local sandbox y cloud `*_SECRET_ARN`), sin valores reales.
- [ ] `git log -p` / `git status` confirman que NINGÚN secreto real ni fixture sensible está commiteado.
- [ ] `docs/setup/external-accounts.md` describe cómo dar de alta cada cuenta y dónde va cada llave (sin valores).

## Orden de ejecución
Corre justo después de **00a** y **ANTES de 00e y 00b**. El orden canónico es
`00a → 00d → 00e → 00b → ...`: primero las cuentas/fixtures (00d), luego el smoke-stamp contra el
sandbox de Facturapi (00e), y solo entonces el schema (00b). Si Facturapi no timbra el caso más simple,
no tiene sentido invertir en las ~20 tablas, la auth y el panel.

## Dependencias
Phase 00a (el monorepo, `.env.local.example`, `.gitignore` y README ya deben existir).
La latencia de aprobación de Meta WhatsApp Business y el onboarding de Facturapi pueden tardar; iniciar
estas altas primero para no bloquear 00e.

## Tiempo estimado
~1 hora de trabajo activo de Claude Code, pero **planear hasta 1 día calendario** por esperas de
aprobación (alta de Meta WhatsApp Business y onboarding de Facturapi pueden no ser instantáneos).
