# Plan de ejecucion - Phase 01: Onboarding fiscal del emisor

Estado: listo para arrancar implementacion en el siguiente prompt.

Este documento convierte `01-emisor-onboarding.md` en un plan operativo. La fase termina cuando
un usuario autenticado con `onboarding_completed = false` puede completar su alta fiscal desde el
panel: subir CSF, revisar datos extraidos, subir CSD, crear/configurar su organizacion en Facturapi,
guardar perfil fiscal + metadata del certificado y quedar desbloqueado para el dashboard.

## Resultado esperado

1. El usuario entra al panel con Clerk.
2. El frontend llama `/me`; si `users.onboarding_completed = false`, lo manda a `/onboarding`.
3. El usuario sube su Constancia de Situacion Fiscal en PDF.
4. El backend guarda la CSF en S3 temporal, la manda al AI Router minimo y Gemini propone datos.
5. El usuario revisa/corrige RFC, razon social, regimen, codigo postal y domicilio fiscal.
6. El usuario sube `.cer`, `.key` y password del CSD.
7. El backend crea la organizacion en Facturapi, actualiza datos fiscales, sube CSD y obtiene la API
   key de test de esa organizacion.
8. El backend guarda:
   - `user_fiscal_profiles`: perfil fiscal default, `facturapi_organization_id`,
     `facturapi_api_key_secret_arn`, `facturapi_mode = 'test'`.
   - `user_csd_certificates`: solo metadata del CSD (`serial`, expiracion, provider, status).
   - `constancia_extractions`: datos extraidos, provider/model/costo si esta disponible.
   - `users.onboarding_completed = true`.
9. El CSD no queda en BD, logs, Secrets Manager permanente ni S3 permanente.

## Lo que ya existe

- Auth del panel con Clerk y wrapper local `apps/admin/src/lib/auth/`.
- Lambda auth con `withAuth`, que inyecta `event.auth.user_id` y `event.auth.user`.
- Endpoint protegido `GET /me`, usado por el dashboard actual.
- Tablas `users`, `user_fiscal_profiles`, `user_csd_certificates`.
- Tabla `constancia_extractions`, con columnas para provider/model/costo.
- Variables base en `.env.local.example`: Facturapi, Gemini, AWS, DB y Clerk.
- `infra/template.yaml` con HTTP API, authorizer y ruta `/me`.

## Hallazgo importante de BD

La tabla `constancia_extractions` tiene hoy un `CHECK` que exige
`user_fiscal_profile_id IS NOT NULL` cuando `target_type = 'fiscal_profile'`.

Eso choca con onboarding: primero extraemos la CSF y apenas despues creamos el perfil fiscal. Para
no inventar perfiles temporales falsos, la implementacion debe agregar una migracion pequena:

- Permitir `target_type = 'fiscal_profile'` con `user_fiscal_profile_id = NULL` mientras la
  extraccion esta pendiente o recien completada.
- Mantener que `client_id` sea `NULL` para `fiscal_profile`.
- Mantener que `target_type = 'client'` si exige `client_id`.
- Al guardar onboarding, actualizar la extraccion con el `user_fiscal_profile_id` real.

Esto respeta los tipos compartidos actuales, porque `ConstanciaExtraction.user_fiscal_profile_id` ya
es nullable en `packages/shared/src/types.ts`.

## Decisiones de implementacion

### CSF vs CSD

- CSF: PDF de datos fiscales. Es sensible, pero no firma facturas. La usaremos para extraccion y
  auditoria temporal.
- CSD: `.cer` + `.key` + password. Es material criptografico para timbrar. Solo vive durante el
  request de guardado y se reenvia a Facturapi. No se persiste.

### Integraciones externas

- Facturapi se consume desde un wrapper local, no desde handlers directos.
- Gemini se consume solo desde `apps/api/src/lib/ai/router.ts`.
- Secrets Manager se consume desde `apps/api/src/lib/secrets.ts`.
- En local, `secrets.ts` puede leer `.env.local`; en AWS debe leer Secrets Manager.

### Facturapi

Flujo planeado:

1. Leer SecretUserKey de Facturapi.
2. `POST /organizations` para crear organizacion.
3. `PUT /organizations/{organization_id}/legal` para datos fiscales.
4. `PUT /organizations/{organization_id}/certificate` para subir CSD.
5. `GET /organizations/{organization_id}/apikeys/test` para obtener la API key de test de la
   organizacion.
6. Guardar esa API key en Secrets Manager y guardar solo su ARN en `user_fiscal_profiles`.

La documentacion actual de Facturapi indica que crear organizaciones usa `SecretUserKey`, que la
organizacion debe completar datos fiscales y CSD antes de emitir, que subir CSD es multipart con
`cer`, `key` y `password`, y que existe un endpoint para obtener la API key de test por organizacion.

### Gemini / AI Router

- El router minimo soportara solo una tarea: `extract_document` para CSF.
- Gemini recibira el PDF inline cuando el archivo sea pequeno.
- La respuesta se pedira como JSON estructurado con schema:
  - `rfc`
  - `legal_name`
  - `tax_regime`
  - `postal_code`
  - `address.street`
  - `address.exterior`
  - `address.interior`
  - `address.neighborhood`
  - `address.city`
  - `address.municipality`
  - `address.state`
  - `confidence_score`
  - `missing_fields`
- La app valida semanticamente el JSON aunque Gemini lo devuelva en formato correcto.
- `extraction_cost` se guarda cuando la respuesta permita calcularlo; si no, queda `NULL` porque la
  columna lo permite.

### Archivos y payloads

- `POST /onboarding/extract`: multipart con `csf` PDF.
- `POST /onboarding/save`: multipart con datos fiscales finales, `extraction_id`, `cer`, `key`,
  `password`.
- Limites iniciales:
  - CSF PDF: maximo conservador para no topar payload de API Gateway.
  - CSD: archivos pequenos; si algun archivo real excede limite, se cambia a upload prefirmado S3.
- CSD nunca se sube a Gemini.
- CSD nunca se registra en `console.log`, errores o metadata.

### Flujo retry-aware

Facturapi, S3, Secrets Manager y Postgres no son una transaccion unica. Para reducir dano si algo
falla:

1. Se crea o reutiliza un perfil fiscal del usuario con onboarding todavia incompleto.
2. Cuando se crea la organizacion en Facturapi, se guarda pronto el `facturapi_organization_id`.
3. Si falla la subida de CSD, el usuario sigue en onboarding y puede reintentar subiendo el CSD otra
   vez. No guardamos el CSD para reintentos automaticos.
4. Solo al final se marca `onboarding_completed = true`.

## Archivos a crear

- `apps/admin/src/pages/Onboarding.tsx`
- `apps/api/src/functions/onboarding-extract.ts`
- `apps/api/src/functions/onboarding-save.ts`
- `apps/api/src/lib/fiscalProfiles.ts`
- `apps/api/src/lib/csdCertificates.ts`
- `apps/api/src/lib/constanciaExtractions.ts`
- `apps/api/src/lib/secrets.ts`
- `apps/api/src/lib/facturapi.ts`
- `apps/api/src/lib/ai/router.ts`
- `apps/api/src/lib/ai/providers/gemini.ts`
- `apps/api/src/lib/http/multipart.ts` o helper equivalente si el parser nativo queda repetido
- `packages/db/migrations/007_onboarding_extractions.sql`

## Archivos a modificar

- `apps/admin/src/App.tsx`: ruta `/onboarding` y redireccion por estado de onboarding.
- `apps/admin/src/lib/auth/hooks.ts`: probablemente un helper para cargar `/me` desde UI.
- `apps/admin/src/components/Layout.tsx`: evitar mostrar shell normal mientras onboarding no esta listo,
  o mostrar una version bloqueada.
- `apps/admin/src/pages/Dashboard.tsx`: dejar de ser el unico sitio que prueba `/me`.
- `apps/api/package.json`: dependencias AWS SDK si el runtime local/tsc las requiere.
- `packages/shared/src/types.ts`: DTOs de request/response para onboarding.
- `infra/template.yaml`: rutas, Lambdas, permisos, bucket temporal, CORS `POST`, timeouts.
- `.env.local.example`: variables locales necesarias para Gemini/Facturapi/S3 si faltan.
- `docs/design/erd.md`: alinear el check de `constancia_extractions` si agregamos la migracion.

## Plan por etapas

### Etapa 0 - Preparacion

- Confirmar rama de trabajo `feat/phase-01-emisor-onboarding`.
- Revisar `git status`.
- Confirmar que no hay cambios ajenos antes de tocar archivos.
- Correr un typecheck base si necesitamos saber el punto de partida.

### Etapa 1 - Contratos y BD

- Agregar DTOs compartidos para onboarding.
- Agregar migracion `007_onboarding_extractions.sql`.
- Crear funciones de BD:
  - crear extraccion pendiente/completada.
  - crear o reutilizar perfil fiscal del usuario.
  - actualizar profile con org id y secret arn.
  - guardar metadata del CSD.
  - marcar onboarding completo.

### Etapa 2 - Infra y secretos

- Agregar bucket temporal de onboarding con cifrado y lifecycle corto.
- Agregar env vars a las Lambdas:
  - `TEMP_UPLOADS_BUCKET`
  - `GEMINI_API_KEY_SECRET_ARN`
  - `FACTURAPI_API_KEY_SECRET_ARN`
  - `FACTURAPI_TEST_MODE`
- Agregar permisos IAM minimos para S3 y Secrets Manager.
- Subir timeout/memoria de Lambdas de onboarding.
- Habilitar CORS `POST`.

### Etapa 3 - AI Router minimo

- Crear interfaz `extractDocument`.
- Crear provider Gemini con prompt especializado en CSF mexicana.
- Pedir JSON estructurado y validar campos criticos.
- Registrar provider/model/costo si aplica.
- Manejar errores con mensajes seguros.

### Etapa 4 - Wrapper Facturapi

- Crear cliente HTTP con `fetch`.
- Normalizar errores de Facturapi sin imprimir CSD ni password.
- Implementar:
  - `createOrganization`
  - `updateOrganizationLegal`
  - `uploadOrganizationCertificate`
  - `getOrganizationTestApiKey`
- Extraer `certificate.serial_number` y `certificate.expires_at` de la respuesta.

### Etapa 5 - Handlers

- `onboarding-extract`:
  - validar auth.
  - leer multipart.
  - validar PDF.
  - guardar CSF temporal en S3.
  - crear/actualizar `constancia_extractions`.
  - llamar AI Router.
  - devolver `extraction_id` + datos propuestos.
- `onboarding-save`:
  - validar auth.
  - leer multipart.
  - validar `extraction_id` pertenece al usuario.
  - validar campos finales.
  - crear/reutilizar perfil.
  - crear/configurar organizacion Facturapi.
  - guardar API key de test en Secrets Manager.
  - guardar metadata CSD.
  - marcar onboarding completo.
  - responder sin secretos.

### Etapa 6 - UI Onboarding

- Crear wizard usable, no landing:
  - paso CSF.
  - revision/correccion de datos.
  - paso CSD.
  - confirmacion final.
- Usar controles claros: inputs, botones con iconos, estados de carga y errores.
- Bloquear avance si faltan campos fiscales minimos.
- No mostrar password despues de enviarlo.
- No poner textos tecnicos largos dentro de la UI; las explicaciones viven en esta guia y en nuestra
  conversacion.

### Etapa 7 - Gate de rutas

- Centralizar carga de `/me`.
- Si no hay sesion: Clerk manda a sign-in.
- Si hay sesion y `onboarding_completed = false`: mandar a `/onboarding`.
- Si onboarding ya termino: mandar a `/dashboard`.
- Evitar loops de redireccion.

### Etapa 8 - Verificacion

Checks automaticos:

- `npm run typecheck`
- `npm run lint`
- `npm run build:admin`
- `npm run build:api`
- `sam validate -t infra/template.yaml`

Checks manuales:

- Login sigue funcionando.
- `/me` sigue creando/cargando usuario.
- Usuario incompleto llega a `/onboarding`.
- CSF real/test extrae RFC, razon social, regimen y CP.
- Se puede corregir un campo antes de guardar.
- Guardado crea `user_fiscal_profiles`.
- Guardado crea `user_csd_certificates` solo con metadata.
- `onboarding_completed` pasa a `true`.
- El usuario ya no queda atrapado en onboarding.
- No aparece `.cer`, `.key`, password, API key ni XML en logs.
- S3 temporal tiene lifecycle y/o borrado confirmado.
- Organizacion existe en Facturapi test.

## Lo que tu vas a necesitar tener listo

- Clerk local funcionando como en Phase 00c.
- Postgres local con migraciones aplicadas.
- Una CSF PDF para prueba.
- Un CSD de prueba o real para test de Facturapi: `.cer`, `.key` y password.
- SecretUserKey de Facturapi.
- API key de Gemini.
- AWS profile/region si probamos Secrets Manager y S3 reales desde local.

Recomendacion: arrancar con credenciales y certificados de test siempre que sea posible. El primer
objetivo es probar el flujo completo sin poner en riesgo material fiscal productivo.

## Riesgos y como los vamos a controlar

- Payload grande en API Gateway: empezamos con limites conservadores; si una CSF real no entra,
  cambiamos a subida directa S3 con URL prefirmada.
- Extraccion imperfecta de IA: el usuario siempre revisa y corrige antes de guardar.
- CSD sensible: no logs, no BD, no secret permanente, no S3 permanente.
- Fallo a mitad de Facturapi: onboarding no se marca completo hasta terminar todo; el usuario puede
  reintentar.
- Facturapi requiere Carta Manifiesto para produccion: Phase 01 deja test mode funcional; la firma
  de manifiesto/live mode se documenta como paso operativo posterior si bloquea produccion.

## Referencias externas revisadas

- Facturapi API: organizaciones, datos fiscales, CSD y API keys por organizacion:
  `https://docs.facturapi.io/api/`
- Gemini API: document understanding y structured outputs:
  `https://ai.google.dev/gemini-api/docs/document-processing`
  `https://ai.google.dev/gemini-api/docs/structured-output`

