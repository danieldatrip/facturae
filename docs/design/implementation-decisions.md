# Decisiones de Implementación — Facturae MVP

Este documento cierra decisiones prácticas antes de escribir código. Su objetivo es reducir
riesgo técnico, costo operativo y re-trabajo, especialmente considerando que el desarrollo lo
liderará un perfil fuerte en Python/SQL/Data Engineering que todavía no domina todo el stack web/AWS.

---

## 1. Stack decidido para el MVP

| Área | Decisión MVP | Por qué |
|---|---|---|
| Frontend | React 18 + Vite + TypeScript strict + Tailwind v3 + shadcn/ui | Stack común, rápido, suficiente para panel admin. |
| Backend | AWS Lambda Node.js 20 + TypeScript | Encaja con webhooks y bajo tráfico inicial. |
| Base de datos | PostgreSQL 16 compatible. MVP cloud: RDS PostgreSQL single-AZ o Aurora Serverless v2 solo si el costo inicial lo justifica. | Evita pagar Aurora provisionado antes de validar tracción. SQL queda portable para migrar a Aurora después. |
| Cliente DB | `pg` | Menos magia que un ORM durante el diseño inicial; más cercano a tu experiencia SQL. |
| IaC | AWS SAM en `infra/template.yaml` | Una sola fuente de infraestructura. |
| Webhooks externos | API Gateway + Lambda ingest + SQS + Lambda worker | Responder rápido, reintentos controlados y procesamiento idempotente. |
| Secretos | Secrets Manager para API keys; CSD no se conserva después de subirlo a Facturapi | Menos costo y menos responsabilidad sobre material fiscal sensible. |
| Storage | S3 con cifrado y lifecycle policies | PDFs/XML finales se conservan; archivos temporales expiran. |
| IA | Gemini para OCR/extracción, Anthropic para intención/conversación, router común desde Phase 01 | Costos bajos en volumen y un único punto de control. |
| Billing | Stripe al final del MVP | El core se valida antes de monetización automática. |

---

## 2. Cambios importantes frente al plan original

### 2.1 PostgreSQL primero, Aurora después
El plan original decía Aurora PostgreSQL desde el inicio. Para el MVP, lo importante es usar
PostgreSQL bien: migraciones SQL, constraints, transacciones, índices y tipos correctos.

La infraestructura debe permitir dos modos:
- **Local/dev:** Docker Postgres o una base local.
- **Cloud MVP:** RDS PostgreSQL single-AZ de bajo costo o Aurora Serverless v2 si conviene por cuenta/región.

Upgrade path: cuando haya tráfico real, evaluar Aurora, RDS Proxy y read replicas. No se construyen
antes de necesitarlos.

### 2.2 No almacenar CSD del emisor
El CSD (`.cer`, `.key`, password) es demasiado sensible para guardarlo de forma permanente si
Facturapi ya puede custodiarlo para timbrar. El flujo correcto del MVP:

1. El usuario sube CSD durante onboarding.
2. Backend lo usa para crear/configurar la organización en Facturapi.
3. Backend guarda solo metadata: serial, expiración, estado y `facturapi_organization_id`.
4. El archivo temporal se borra o expira por lifecycle de S3.

Si en el futuro se cambia de PAC o se requiere timbrado directo, se reabre esta decisión con KMS
y envelope encryption. No para el MVP.

### 2.3 SQS para webhooks
WhatsApp, Stripe y otros proveedores pueden reintentar, duplicar eventos o esperar respuestas rápidas.
Por eso los webhooks públicos deben hacer poco:

1. Validar firma/token.
2. Insertar `webhook_events` con UNIQUE `(source, external_event_id)`.
3. Encolar un mensaje SQS si es nuevo.
4. Responder 2xx.

El worker procesa el evento y actualiza `processing_status`. Esto reduce timeouts, costos por
reintentos y bugs difíciles de reproducir.

### 2.4 Timbrado recuperable, no transacción única
RDS, Facturapi, S3 y WhatsApp no pueden participar en una misma transacción. Por eso el timbrado
se diseña como máquina de estados:

`draft` → `stamping` → `stamped` o `stamp_failed`

Regla: una factura timbrada nunca se vuelve a timbrar por error. Si falla S3 o WhatsApp después
del timbrado, se trata como error operativo recuperable, no como nuevo timbrado.

### 2.5 Créditos con idempotencia
El consumo de crédito debe ser transaccional en PostgreSQL y exacto por factura:

- `credit_transactions.idempotency_key` evita doble consumo.
- El consumo usa locks sobre `credit_packages`.
- Si se pre-consume antes de Facturapi y el timbrado falla, se registra un reembolso del crédito.
- Si un proceso se cae a mitad, un job de reconciliación revisa facturas en `stamping` atascadas.

---

## 3. Decisiones abiertas que NO bloquean el MVP

- Elegir RDS PostgreSQL single-AZ vs Aurora Serverless v2 depende de costos reales de la cuenta AWS.
- Agregar RDS Proxy se decide solo cuando haya señales de saturación de conexiones.
- OpenAI queda como fallback opcional; no se configura hasta que Gemini/Anthropic fallen en casos reales.
- RLS en PostgreSQL se deja para antes de multi-cuenta; el MVP usa scoping por `user_id` en app.
- Cancelación CFDI y complementos de pago siguen fuera del MVP.
