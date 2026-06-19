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
Backend > RDS: registra webhook_event (idempotencia)
Backend > Secrets: lee Facturapi + API keys de IA
Backend > S3: guarda PDF recibido
Backend > RDS: carga user_memory (clientes conocidos)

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
  Backend > Facturapi: timbra CFDI
  Facturapi > SAT: timbrado oficial
  SAT --> Facturapi: UUID fiscal
  Facturapi --> Backend: XML + PDF + UUID
  Backend > S3: guarda XML + PDF
  Backend > RDS: invoice=stamped, resta 1 credito
  Backend > WhatsApp: envia factura (PDF + XML)
  WhatsApp > Emisor: recibe su factura
}
```

## Puntos clave del flujo
- **Idempotencia primero:** el `webhook_event` se registra antes de procesar; un evento
  duplicado de Meta se ignora.
- **IA ruteada:** Gemini lee el PDF (barato), Anthropic interpreta la intención y matchea
  el cliente conocido (usando `user_memory`). El router devuelve modelo + costo, que se
  guardan en `constancia_extractions`.
- **Borrador persistente:** el borrador es un `invoice` con `status = draft` — sobrevive si
  el emisor se distrae antes de confirmar (no es JSON efímero de sesión).
- **Créditos antes de timbrar:** sin créditos no se timbra; con créditos se timbra, se
  guarda XML/PDF en S3 y se resta 1 del ledger.
- **Trazabilidad:** `invoices.source_message_id` liga la factura al mensaje que la originó.
