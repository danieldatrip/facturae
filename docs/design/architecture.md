# Arquitectura — Facturae

Facturae es, en el fondo, una **capa de orquestación** sobre servicios que ya existen
(Facturapi, WhatsApp, Stripe, modelos de IA). El backend recibe mensajes de WhatsApp,
extrae datos con IA, timbra con Facturapi y responde — todo sobre AWS, pero con PostgreSQL
portable para no casarse con Aurora antes de validar el MVP.

Código en sintaxis **Eraser** (diagram-as-code) — pegar en [eraser.io](https://eraser.io).

```eraser
title Facturae — Arquitectura

Emisor [icon: user, color: gray]

Meta [icon: meta, color: blue] {
  WhatsApp Cloud API [icon: whatsapp]
}

Panel Admin [icon: monitor, color: gray] {
  React Vite [icon: react]
}

AWS [icon: aws, color: orange] {
  API Gateway [icon: aws-api-gateway]
  Lambda Webhook Ingest [icon: aws-lambda]
  SQS Webhook Queue [icon: aws-sqs]
  Lambda Webhook Worker [icon: aws-lambda]
  Lambda Facturacion [icon: aws-lambda]
  Lambda Cron [icon: aws-lambda]
  AI Router [icon: shuffle]
  EventBridge [icon: aws-eventbridge]
  PostgreSQL RDS [icon: aws-rds]
  S3 [icon: aws-simple-storage-service]
  Secrets Manager [icon: aws-secrets-manager]
}

AI Providers [color: green] {
  Gemini Flash [icon: google]
  Anthropic [icon: anthropic]
  OpenAI [icon: openai]
}

Servicios Externos [color: green] {
  Facturapi [icon: file-text]
  Stripe [icon: stripe]
  Clerk [icon: key]
}

SAT [icon: bank, color: red]

// --- Entrada WhatsApp ---
Emisor > WhatsApp Cloud API: PDF + mensaje
WhatsApp Cloud API > API Gateway: webhook entrante
API Gateway > Lambda Webhook Ingest: valida firma/token
Lambda Webhook Ingest > PostgreSQL RDS: registra webhook_event
Lambda Webhook Ingest > SQS Webhook Queue: encola evento nuevo
SQS Webhook Queue > Lambda Webhook Worker: procesa con reintentos
Lambda Webhook Worker > Lambda Facturacion: dispara proceso

// --- Backend orquesta ---
Lambda Facturacion > Secrets Manager: lee credenciales
Lambda Facturacion > PostgreSQL RDS: lee/escribe datos
Lambda Facturacion > S3: guarda PDF/XML
Lambda Facturacion > AI Router: tareas de IA
Lambda Facturacion > Facturapi: timbra CFDI
Facturapi > SAT: timbrado oficial
Lambda Facturacion > WhatsApp Cloud API: responde factura

// --- AI Router reparte ---
AI Router > Secrets Manager: lee API keys de IA
AI Router > Gemini Flash: OCR / lectura de PDF
AI Router > Anthropic: intencion + chat
AI Router > OpenAI: fallback opcional

// --- Billing ---
Stripe > API Gateway: webhook de pago
React Vite > Stripe: checkout
API Gateway > Lambda Webhook Ingest: webhook Stripe

// --- Cron de memoria y recordatorios ---
EventBridge > Lambda Cron: dispara periodico
Lambda Cron > AI Router: genera recap MD
Lambda Cron > PostgreSQL RDS: actualiza user_memory

// --- Panel admin ---
React Vite > API Gateway: consultas
React Vite > Clerk: autenticacion
```

## Componentes

**Capa de usuario**
- **Emisor** opera por WhatsApp; el negocio vive en el chat, no en una pantalla.
- **Panel Admin** (React + Vite) para configurar agente, ver historial, clientes, catálogo y créditos.

**AWS**
- **API Gateway** — punto de entrada de webhooks (WhatsApp, Stripe) y de las consultas del panel.
- **Lambda Webhook Ingest** — recibe y valida eventos entrantes; idempotencia vía `webhook_events`.
- **SQS Webhook Queue** — desacopla el request público del procesamiento; reduce timeouts y duplicados.
- **Lambda Webhook Worker** — procesa eventos encolados con reintentos controlados.
- **Lambda Facturacion** — orquesta el flujo de timbrado.
- **Lambda Cron** — disparada por EventBridge para recap de memoria y recordatorios.
- **AI Router** — módulo `apps/api/src/lib/ai/` que rutea cada tarea al proveedor correcto.
- **PostgreSQL RDS-compatible** — la BD (ver `erd.md`). MVP: RDS PostgreSQL single-AZ o Aurora
  Serverless v2 si el costo lo justifica. Mantener SQL portable para poder cambiar de opción.
- **S3** — XML/PDF de facturas y PDFs recibidos.
- **Secrets Manager** — API keys de proveedores. El CSD del emisor se usa temporalmente para
  configurar Facturapi y no se conserva en el MVP.

**Proveedores de IA (vía AI Router)**
- **Gemini Flash** — lectura/OCR de documentos (volumen, barato).
- **Anthropic** — interpretación de intención y conversación (calidad de razonamiento).
- **OpenAI** — fallback opcional.

**Servicios externos**
- **Facturapi** — timbrado CFDI ante el SAT; también valida claves y datos fiscales.
- **Stripe** — suscripciones y compra de paquetes de créditos.
- **Clerk** — autenticación del panel y verificación de JWT en Lambda.

## Costuras (dónde el dato toca cada servicio)
El ERD ya "conoce" cada integración por columnas de IDs externos: `clerk_user_id`,
`facturapi_organization_id`, `facturapi_customer_id`, `facturapi_invoice_id`,
`whatsapp_message_id`, `stripe_customer_id`, `stripe_subscription_id`,
`stripe_payment_intent_id`, `*_s3_reference`, `*_secret_arn`.
La mecánica de conexión (esta arquitectura) es aparte del modelo de datos.

## Decisiones de costo
- No usar Aurora provisionado, RDS Proxy ni OpenAI fallback al inicio salvo necesidad real.
- Usar S3 lifecycle para archivos temporales de onboarding y PDFs recibidos.
- No crear tres secrets por usuario para CSD; se descarta el material tras subirlo a Facturapi.
- Mantener IA detrás de router para cambiar modelos según costo/precisión sin tocar negocio.
