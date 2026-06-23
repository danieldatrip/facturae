# Secuencia — Flujo estrella: PDF a Factura Timbrada

El "viaje de una factura": el emisor manda un PDF + mensaje por WhatsApp y recibe su CFDI
timbrado. Si entiendes esta figura, entiendes el corazón de Facturae.

Código en sintaxis **Eraser** (diagram-as-code) — pegar en [eraser.io](https://eraser.io).
(API Gateway está colapsado dentro de "Backend" porque en la secuencia es solo paso de entrada.)

```eraser
title Facturae — Flujo: PDF a Factura Timbrada

Emisor [icon: user]
WhatsApp [icon: whatsapp]
Backend [icon: aws-lambda]
Queue [icon: aws-sqs]
Secrets [icon: aws-secrets-manager]
S3 [icon: aws-simple-storage-service]
RDS [icon: aws-rds]
AI Router [icon: shuffle]
Gemini [icon: google]
Anthropic [icon: anthropic]
Facturapi [icon: file-text]
SAT [icon: bank]

Emisor > WhatsApp: PDF + "factura para Sofia, $5,000 diseno"
WhatsApp > Backend: webhook (mensaje entrante)
Backend > RDS: valida firma + registra webhook_event (source + external_event_id)
Backend > Queue: encola evento nuevo
Backend --> WhatsApp: 200 rápido

Queue > Backend: worker procesa evento
Backend > Secrets: lee Facturapi + API keys de IA
Backend > S3: guarda PDF recibido temporal
Backend > RDS: guarda message + carga user_memory

Backend > AI Router: procesa documento + mensaje
AI Router > Gemini: OCR / lectura del PDF
Gemini --> AI Router: texto extraido
AI Router > Anthropic: interpreta intencion ("Sofia", concepto)
Anthropic --> AI Router: RFC, monto, concepto estructurados
AI Router --> Backend: datos listos + modelo/costo usado

Backend > RDS: crea invoice (status=draft) + constancia_extraction
Backend > WhatsApp: "Facturar a Sofia Perez, $5,000 diseno. Confirmas?"
WhatsApp > Emisor: muestra resumen
Emisor > WhatsApp: "si"
WhatsApp > Backend: confirmacion

Backend > RDS: verifica creditos disponibles

alt [sin creditos] {
  Backend > WhatsApp: "Sin creditos. Compra un paquete"
  WhatsApp > Emisor: link de pago
}
else [con creditos] {
  Backend > RDS: status=stamping + consume crédito idempotente
  Backend > Facturapi: timbra CFDI
  Facturapi > SAT: timbrado oficial
  SAT --> Facturapi: UUID fiscal
  Facturapi --> Backend: XML + PDF + UUID
  Backend > S3: guarda XML + PDF
  Backend > RDS: invoice=stamped + snapshots fiscales
  Backend > WhatsApp: envia factura (PDF + XML)
  WhatsApp > Emisor: recibe su factura
}

alt [Facturapi falla] {
  Backend > RDS: invoice=stamp_failed + error normalizado
  Backend > RDS: refund crédito idempotente
  Backend > WhatsApp: error legible + pedir correccion
}

alt [S3 o WhatsApp falla despues del timbrado] {
  Backend > RDS: invoice sigue stamped + error operativo recuperable
  Backend > RDS: registra reminder/retry de entrega
}
```

## Puntos clave del flujo
- **Webhook delgado:** se valida, registra y encola; el request público responde rápido.
- **Idempotencia primero:** el `webhook_event` se registra por `(source, external_event_id)`
  antes de procesar; un evento duplicado de Meta se ignora.
- **IA ruteada:** Gemini lee el PDF (barato), Anthropic interpreta la intención y matchea
  el cliente conocido (usando `user_memory`). El router devuelve modelo + costo, que se
  guardan en `constancia_extractions`.
- **Borrador persistente:** el borrador es un `invoice` con `status = draft` — sobrevive si
  el emisor se distrae antes de confirmar (no es JSON efímero de sesión).
- **Créditos idempotentes:** sin créditos no se timbra; con créditos se consume de forma
  transaccional antes del intento y se reembolsa si Facturapi falla.
- **Timbrado recuperable:** si Facturapi ya timbró pero falla S3/WhatsApp, NO se vuelve a timbrar.
  Se guarda el XML/PDF o se reintenta entrega según el punto fallido.
- **Trazabilidad:** `invoices.source_message_id` liga la factura al mensaje que la originó.
