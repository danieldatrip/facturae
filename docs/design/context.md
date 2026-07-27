# Documento de Contexto Técnico — Facturae

> **Para qué sirve este documento:** es la fuente de verdad del *porqué* del modelo. El ERD
> dice *qué* tablas existen; esto dice *por qué* son así y qué decisiones las moldearon.
> Leerlo antes de implementar cualquier fase que toque su dominio.

---

## 1. Principios de diseño del proyecto

1. **El grano y las relaciones se decidieron primero; las columnas son secundarias.** Cada
   tabla tiene un grano claro ("una fila = ...").
2. **Datos crudos se guardan; lo calculable se deriva.** Excepción consciente: los totales
   fiscales que devuelve Facturapi se guardan como snapshot (son el comprobante, no un cálculo nuestro).
3. **Capturar-ahora-o-perder:** eventos de WhatsApp, transiciones de estado y timbrados se
   registran en el momento.
4. **MVP primero, ganchos después:** el esquema deja listos los ganchos de multi-cuenta,
   receptor y cancelación sin construirlos.
5. **Configuración como datos:** los planes viven en la tabla `plans`, no hardcodeados.
6. **La realidad fiscal manda:** si el modelo no aguanta una regla del SAT, el modelo está mal.
7. **Integraciones recuperables:** ningún flujo que toque Facturapi, S3, WhatsApp o Stripe asume
   una transacción única. Todo debe poder reintentarse sin duplicar efectos.

---

## 2. El negocio en una página

Facturae permite a un **emisor** (quien factura) generar CFDIs por WhatsApp: manda un PDF
(constancia de situación fiscal del cliente, o un ticket) y/o un mensaje, la IA extrae los
datos, el emisor confirma en el chat, y el sistema timbra vía Facturapi y le regresa la
factura (XML + PDF). Con el tiempo el sistema recuerda a los clientes del emisor, de modo
que basta "hazme una factura para Sofía por diseño".

Existe además un **panel web** donde el emisor configura su agente, ve estadísticas e
historial, y gestiona su base de clientes, su catálogo de productos/servicios y sus créditos.

El consumo se monetiza con **créditos**: una suscripción mensual deposita créditos, y se
pueden comprar paquetes sueltos. Cada factura timbrada consume un crédito.

**Dominios (módulos):** 1) Cuenta del emisor · 2) Clientes y catálogo · 3) Facturación ·
4) Monetización (créditos/billing) · 5) Conversación y memoria · 6) Operaciones y auditoría.

**Alcance MVP fase 1:** un solo emisor por cuenta. Diferido: el flujo del receptor
(escaneo de QR para pedir factura) y el multi-cuenta para contadores (ver `_exclusions.md`).

---

## 3. Modelo conceptual central (los pilares)

| Pilar | Qué ES | Qué NO es |
|---|---|---|
| **Emisor** (`users` + `user_fiscal_profiles`) | El usuario que factura. Sube su Constancia de Situación Fiscal al registrarse; de ahí salen su RFC, razón social y régimen. | NO es el cliente que recibe la factura. La CSF del emisor ≠ la constancia de un cliente. |
| **Factura** (`invoices`) | El CFDI. Nace como borrador (`status=draft`) y al confirmar pasa a `stamped` con su UUID fiscal. | Un borrador NO es una tabla aparte ni un JSON efímero de sesión: es un `invoice` con estado draft, que sobrevive aunque el emisor se distraiga. |
| **Cliente/Receptor** (`clients`) | El cliente del emisor a quien se le factura. Su RFC viene de un PDF en el chat o ya está guardado. | NO es el emisor. NO se confunde con `user_fiscal_profiles`. |
| **Crédito** (`credit_packages` + `credit_transactions`) | El consumible que habilita timbrar. Modelo acumulable tipo Splice: la suscripción deposita, los paquetes suman, cada factura resta 1. | NO es un saldo único sin historial. El ledger (`credit_transactions`) es la fuente de verdad; el balance disponible se deriva de buckets vigentes. |
| **Memoria** (`user_memory`) | El recap por usuario (clientes conocidos, conceptos frecuentes) que viaja entre conversaciones y ahorra tokens. | NO es el estado efímero de la sesión de WhatsApp (eso es `whatsapp_sessions.context_data`). |

**Patrón backbone — la cadena de trazabilidad:**
`messages` → `invoices` (draft) → `invoices` (stamped) → `invoice_items`, con
`invoices.source_message_id` ligando cada factura al mensaje que la originó. En paralelo,
el **ledger de créditos** (`credit_transactions`) es un libro inmutable: cada depósito y
cada consumo deja una fila con `balance_after`. Estos dos backbones (trazabilidad fiscal +
ledger de créditos) son los que sostienen la integridad del sistema.

---

## 4. Los dominios (lógica, entidades, grano, relaciones)

### Dominio 1 — Cuenta del emisor
**Lógica:** al registrarse (vía Clerk), el emisor sube su CSF y su CSD (Certificado de Sello
Digital). La CSF la lee la IA para poblar el perfil fiscal; el CSD se usa para configurar
Facturapi y después se descarta. El CSD es material altamente sensible, por eso el MVP no lo
conserva de forma permanente.

- `users` — grano: una fila = una cuenta de usuario. Ligada a Clerk por `clerk_user_id`.
- `user_fiscal_profiles` — grano: una fila = un perfil fiscal (RFC) del emisor. Es 1:N con
  `users` y tiene `is_default` **a propósito**: el gancho para multi-RFC (persona física +
  moral) y contadores, sin rediseñar. Guarda referencias externas de Facturapi, no material CSD.
- `user_csd_certificates` — grano: una fila = metadata del CSD activo o histórico de un perfil.
  **No guarda `.cer`, `.key` ni password.** Solo serial, huella SHA-256, expiración, estado,
  proveedor y fecha de subida a Facturapi. La huella permite impedir que el mismo CSD activo se
  asocie a otro emisor sin conservar el certificado. `certificate_expires_at` habilita avisar antes de que venza un CSD
  (timbrados fallidos evitados).

### Dominio 2 — Clientes y catálogo
**Lógica:** el emisor mantiene su base de clientes (receptores) y su lista de cosas que
factura. Ambas son del usuario, no globales.

- `clients` — grano: una fila = un cliente del emisor. UNIQUE parcial `(user_id, rfc)` solo para
  clientes activos. `source` distingue alta manual (panel) de alta por WhatsApp. Se valida contra
  el SAT vía Facturapi y se guarda `facturapi_customer_id` para no repetir datos fiscales al timbrar.
- `catalog_items` — grano: una fila = un producto/servicio frecuente del emisor. **No es el
  catálogo del SAT.** El catálogo SAT (`c_ClaveProdServ`, 55k+ claves que cambian varias veces
  al año) vive en Facturapi, que valida y expone búsqueda; nosotros solo guardamos la clave
  elegida. Por eso se llama `catalog_items` y no `products`: una clave SAT es producto **o**
  servicio indistintamente (`item_type` es solo para que el usuario filtre su lista).
  `tax_object` = el ObjetoImp obligatorio de CFDI 4.0.

### Dominio 3 — Facturación
**Lógica:** el corazón. Un borrador se confirma y se timbra. La confirmación es 100%
conversacional ("con un sí basta"); no hay pantalla intermedia.

- `invoices` — grano: una fila = una factura (en cualquier estado de su ciclo). `status`
  incluye `draft` → `stamping` → `stamped` / `stamp_failed` → (futuro) `cancelled`. Los totales
  son snapshot fiscal de Facturapi. `source_message_id` da la trazabilidad al chat. Campos de
  error e intento permiten recuperar fallas sin timbrar dos veces.
- `invoice_items` — grano: una línea (concepto) de una factura. Referencia opcional a
  `catalog_items` (puede venir de un ítem guardado o ser ad-hoc).
- `invoice_recipients` — grano: un envío de la factura (canal, destino, si llegó). Patrón
  cabecera + cumplimientos separados: soporta reenvíos y múltiples canales.

### Dominio 4 — Monetización (créditos y billing)
**Lógica:** modelo Splice confirmado — un balance acumulable por buckets, con consumo FIFO
por expiración. La suscripción y los paquetes son ambos "grants" de créditos.

- `plans` — catálogo de planes (configuración como datos). `credits_expire_days` define la
  vigencia de los créditos de ese plan.
- `subscriptions` — grano: una suscripción de Stripe del emisor.
- `credit_packages` — grano: un bucket de créditos (sea de compra única o de depósito mensual
  de suscripción; `source` los distingue). `credits_remaining` + `expires_at` permiten consumo
  FIFO. Es el grant.
- `credit_transactions` — grano: un movimiento (depósito o consumo). **Ledger inmutable,
  fuente de verdad.** `balance_after` deja el saldo a cada paso e `idempotency_key` evita doble
  consumo o doble depósito.
- `payments` — grano: un pago de Stripe. Separado de los grants para no mezclar dinero con créditos.

### Dominio 5 — Conversación y memoria
**Lógica:** WhatsApp consume tokens en cada lectura de chat. Para evitar releer todo, un cron
resume periódicamente la conversación en un MD por usuario y archiva los mensajes viejos. Los
mensajes de números desconocidos pueden aterrizar sin `user_id` hasta resolverse.

- `whatsapp_sessions` — grano: una sesión/hilo de WhatsApp. `context_data` es estado efímero
  de la conversación en curso (no es la memoria persistente).
- `messages` — grano: un mensaje individual. `archived` lo marca el cron cuando ya lo resumió
  (no se borra del usuario, solo sale del contexto de la IA).
- `user_memory` — grano: una fila por usuario (UNIQUE `user_id`). El recap MD + clientes y
  productos conocidos. Es lo que permite "factura para Juanito" sin releer el historial.

### Dominio 6 — Operaciones y auditoría
**Lógica:** lo transversal que sostiene la operación segura.

- `reminders` — grano: un recordatorio programado (lo procesa el cron por `scheduled_for`).
- `constancia_extractions` — grano: una extracción de IA. `target_type` + dos FK nulables
  permiten que sirva tanto al onboarding del emisor (su CSF) como al alta de un cliente. Guarda
  `ai_provider`/`ai_model`/`extraction_cost` para auditar costo y precisión por modelo.
- `audit_logs` — grano: una acción sensible registrada (timbrado, cambio fiscal, pago).
- `webhook_events` — grano: un evento externo entrante (WhatsApp/Stripe/Facturapi futuro).
  UNIQUE `(source, external_event_id)` = idempotencia. Sin FK: es zona de aterrizaje cruda.
  Primero se registra y luego se procesa vía worker/SQS.

---

## 5. Catálogo de entidades

| Entidad | Dominio | Grano (una fila = ...) |
|---|---|---|
| `users` | 1 | una cuenta de usuario |
| `user_fiscal_profiles` | 1 | un RFC/perfil fiscal del emisor |
| `user_csd_certificates` | 1 | metadata del CSD de un perfil |
| `clients` | 2 | un cliente/receptor del emisor |
| `catalog_items` | 2 | un producto/servicio frecuente del emisor |
| `invoices` | 3 | una factura (draft → stamped) |
| `invoice_items` | 3 | una línea/concepto de factura |
| `invoice_recipients` | 3 | un envío de una factura |
| `plans` | 4 | un plan disponible (config) |
| `subscriptions` | 4 | una suscripción de Stripe |
| `credit_packages` | 4 | un bucket de créditos (grant) |
| `credit_transactions` | 4 | un movimiento de crédito (ledger) |
| `payments` | 4 | un pago de Stripe |
| `whatsapp_sessions` | 5 | una sesión de WhatsApp |
| `messages` | 5 | un mensaje del chat |
| `user_memory` | 5 | la memoria viva de un usuario |
| `reminders` | 6 | un recordatorio programado |
| `constancia_extractions` | 6 | una extracción de IA |
| `audit_logs` | 6 | una acción sensible auditada |
| `webhook_events` | 6 | un evento externo entrante |

---

## 6. Patrones transversales

- **Ledger inmutable** (`credit_transactions`): nunca un saldo suelto; siempre historial con `balance_after`.
- **Estados con trazabilidad** (`invoices.status`, `source_message_id`): el camino se reconstruye.
- **Idempotencia de eventos externos** (`webhook_events`): registrar antes de procesar.
- **Webhooks delgados + workers**: validar, guardar evento, encolar, responder; procesar fuera del request.
- **Capa de abstracción para proveedores**: `auth/` (Clerk), `ai/` (router de modelos),
  wrappers de Facturapi/WhatsApp/Stripe. El código nunca llama al proveedor directo.
- **Secretos fuera de la BD**: API keys en Secrets Manager; CSD no persistente en el MVP.
- **Cabecera + cumplimientos** (`invoices` + `invoice_recipients`): soporta parciales/reenvíos.
- **Catálogo externo, referencia local** (`catalog_items` apunta a claves SAT en Facturapi).

---

## 7. Decisiones abiertas

1. **Expiración del borrador:** el borrador es `invoice` con `status=draft` (decidido). Abierto:
   ¿caduca si no se confirma en X tiempo, o se queda indefinidamente?
2. **Vigencia de créditos de suscripción:** `plans.credits_expire_days` la gobierna. Recomendación
   MVP: créditos de suscripción expiran en 60-90 días para controlar pasivo; paquetes comprados
   pueden tener vigencia más larga.
3. **Precisión de Gemini en constancias mexicanas:** se mide con `ai_*` en `constancia_extractions`
   tras unos meses; decidir con datos si conviene escalar a Anthropic para ciertos casos.
4. **Estados de `constancia_extractions`:** ¿hace falta más granularidad para correcciones
   manuales repetidas, o basta `required_manual_correction`?
5. **Multi-cuenta:** diferido, ganchos listos (`user_fiscal_profiles` 1:N, RLS pendiente).
   Decisión de cuándo activarlo es de producto, no técnica.
