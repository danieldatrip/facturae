# Cuentas externas y fixtures — guía de setup (Phase 00d)

Guía de alta de TODAS las cuentas de proveedores externos que las fases del MVP asumen como
existentes, y del material de prueba (fixtures) que vive en local. Este documento describe DÓNDE
conseguir y DÓNDE pegar cada llave — **nunca contiene valores reales**.

Reglas base (de `docs/mvp-phases/_rules.md`):

- **Dos hogares por secreto.** Llaves de sandbox/test → `.env.local` (gitignored). Llaves reales
  (live) → AWS Secrets Manager; las variables `*_SECRET_ARN` de `.env.local.example` apuntan al
  secret y los Lambdas las leen vía `apps/api/src/lib/secrets.ts`.
- **Nunca** secretos en el repo, en la BD, ni en logs.
- La plantilla completa de variables está en `.env.local.example` (raíz del repo).

---

## 1. AWS

**Qué da:** cuenta + usuario IAM (o SSO) con perfil de CLI para deploy con SAM.

1. Crear cuenta en [aws.amazon.com](https://aws.amazon.com) (o usar la existente).
2. Crear un usuario IAM con permisos de deploy (o configurar SSO) y correr `aws configure`
   (o `aws configure sso`) para dejar un perfil local.
3. Llenar en `.env.local`: `AWS_REGION` (ej. `us-east-1`) y `AWS_PROFILE` (nombre del perfil).

**Verificación:** `aws sts get-caller-identity` responde con tu cuenta.

## 2. Facturapi (PAC — timbrado CFDI)

**Qué da:** llave **test mode** (`sk_test_...`) y, cuando se pase a producción, llave
**live mode** (`sk_live_...`).

1. Crear cuenta en [facturapi.io](https://www.facturapi.io).
2. En el dashboard, copiar la **API key de modo test** (`sk_test_...`).
3. Llenar en `.env.local`: `FACTURAPI_API_KEY` (la test) y `FACTURAPI_TEST_MODE=true`.

**Nota importante de sandbox** (confirmado en su [quickstart](https://docs.facturapi.io/docs/quickstart/)):
el modo test ya trae **emisor y CSD de sandbox precargados**. Para timbrar de prueba (Phase 00e)
NO hace falta subir CSD propio ni configurar datos fiscales del emisor — solo la llave test y un
receptor con RFC de prueba (ver sección de fixtures). El CSD real del emisor entra hasta el
onboarding (Phase 01), y ahí se sube a Facturapi de forma temporal (no se conserva — regla de CSD).

**Cloud:** la llave live va a Secrets Manager; `FACTURAPI_API_KEY_SECRET_ARN` apunta a ese secret.

## 3. Google Gemini

**Qué da:** API key de Google AI Studio.

1. Entrar a [aistudio.google.com](https://aistudio.google.com) → "Get API key".
2. Llenar en `.env.local`: `GEMINI_API_KEY`.

**Cloud:** `GEMINI_API_KEY_SECRET_ARN`. El código nunca llama a Gemini directo: todo pasa por el
AI Router (`apps/api/src/lib/ai/router.ts`, Phase 01/07).

## 4. Anthropic

**Qué da:** API key de la consola de Anthropic.

1. Entrar a [console.anthropic.com](https://console.anthropic.com) → API Keys → crear una.
2. Llenar en `.env.local`: `ANTHROPIC_API_KEY`.

**Cloud:** `ANTHROPIC_API_KEY_SECRET_ARN`. Igual que Gemini: solo vía AI Router.

## 5. Clerk (auth)

**Qué da:** publishable key (`pk_test_...`), secret key (`sk_test_...`), JWT issuer/JWKS URL.

1. Crear aplicación en [dashboard.clerk.com](https://dashboard.clerk.com).
2. En API Keys copiar publishable + secret; el issuer es la URL del dominio de la app
   (`https://<tu-app>.clerk.accounts.dev`).
3. Llenar en `.env.local`: `VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER`.

**Cloud:** `CLERK_SECRET_KEY` va a Secrets Manager (la publishable es pública). El panel consume
Clerk solo vía `apps/admin/src/lib/auth/` y las Lambdas verifican JWT vía `apps/api/src/lib/auth/`.

## 6. Meta WhatsApp Business (Cloud API)

**Qué da:** access token (temporal o permanente), `phone_number_id`, app secret. El **verify
token lo inventa el dev** (cadena aleatoria).

1. Crear app de tipo Business en [developers.facebook.com](https://developers.facebook.com) y
   agregar el producto **WhatsApp**.
2. De "API Setup" copiar el **access token** y el **`phone_number_id`** (Meta da un número de
   prueba con token temporal; el token permanente se genera con un system user del Business Manager).
3. De App Settings → Basic copiar el **app secret** (valida la firma `X-Hub-Signature-256` de los
   webhooks entrantes — regla de firmas de `_rules.md`).
4. **Inventar** un verify token (cadena aleatoria) y guardarlo; debe quedar IDÉNTICO en
   `.env.local` y en el campo "Verify token" al registrar el Callback URL en el panel de Meta
   (eso ocurre en la fase del webhook, no aquí).
5. Llenar en `.env.local`: `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`,
   `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`.

**Probar el webhook en local** (fases posteriores): exponer `sam local start-api` (puerto 3000)
con `ngrok http 3000` y registrar la URL HTTPS de ngrok como Callback URL; alternativa, desplegar
un stack de pruebas y leer `sam logs`.

**Cloud:** `WHATSAPP_ACCESS_TOKEN_SECRET_ARN` y el app secret van a Secrets Manager;
`WHATSAPP_VERIFY_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` son config.

## 7. Stripe (billing)

**Qué da:** secret key de test (`sk_test_...`) y webhook signing secret (`whsec_...`).

1. Crear cuenta en [dashboard.stripe.com](https://dashboard.stripe.com); activar modo test.
2. De Developers → API keys copiar la **secret key de test**.
3. El **webhook signing secret** sale al crear el endpoint de webhook (Developers → Webhooks) o,
   en local, de `stripe listen` (Stripe CLI).
4. Llenar en `.env.local`: `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET`.

**Cloud:** `STRIPE_SECRET_KEY_SECRET_ARN` y el signing secret van a Secrets Manager.

---

## Fixtures de prueba (directorio `fixtures/`, SOLO local)

`fixtures/` está **completamente ignorado por git** (ver `.gitignore`) porque contiene material
fiscal sensible. Es un scratch local: cada dev junta ahí sus propios artefactos siguiendo este
inventario. **Nada de lo que esté en `fixtures/` se commitea, se sube a S3 ni a ningún servicio.**

| Fixture | Qué es | De dónde sale |
|---|---|---|
| `fixtures/csf-ejemplo.pdf` | Constancia de Situación Fiscal (PDF del SAT) | Una CSF propia o de muestra. Prueba la extracción de datos por IA (Phase 01). |
| `fixtures/csd-test/*.cer`, `*.key`, `csd-password.txt` | Set de CSD de **prueba** (nunca uno real) | El SAT publica CSD de prueba para su ambiente de pruebas y Facturapi documenta un set de sandbox. **No bloquea 00e** (el sandbox trae CSD precargado); se necesita hasta Phase 01 para probar el onboarding. |
| `fixtures/ticket-ejemplo.pdf` (o `.jpg`) | Ticket/recibo de compra de muestra | Cualquier ticket sin datos personales; prueba la extracción de conceptos por IA (Phase 07/08). |

### RFCs de prueba (receptor)

Para armar payloads de prueba contra el sandbox de Facturapi (Phase 00e/02/05):

| RFC | Uso |
|---|---|
| `XAXX010101000` | RFC genérico del SAT — "público en general" (receptor nacional sin RFC propio) |
| `XEXX010101000` | RFC genérico del SAT — receptor extranjero |

El RFC del **emisor** en sandbox lo pone Facturapi (emisor de prueba precargado en modo test);
no hay que configurarlo.

---

## Checklist de cierre de la fase 00d

- [ ] `aws sts get-caller-identity` responde.
- [ ] Llave test de Facturapi en `.env.local` (`FACTURAPI_API_KEY`).
- [ ] API keys de Gemini y Anthropic en `.env.local`.
- [ ] Llaves de Clerk en `.env.local` (desde Phase 00c).
- [ ] Credenciales de WhatsApp (access token, phone number id, app secret) y verify token inventado.
- [ ] Llave test de Stripe y webhook signing secret.
- [ ] `fixtures/` existe, gitignored, con los artefactos del inventario.
- [ ] `git status` no muestra nada de `fixtures/` ni ningún secreto real.
