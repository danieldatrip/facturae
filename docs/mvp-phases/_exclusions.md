# Exclusiones del MVP — Facturae

Features documentadas como DIFERIDAS. Claude Code NO debe construir nada de esta lista
a menos que se indique explícitamente en una fase posterior.

---

## Flujo del receptor (escaneo de QR para pedir factura)
- **Por qué se difiere:** El MVP fase 1 es solo el emisor. El receptor es un segundo tipo de usuario con su propio flujo.
- **Gancho para reintroducir:** El modelo ya separa emisor (`users` + `user_fiscal_profiles`) de cliente (`clients`); el receptor sería un nuevo actor sobre `invoices`.
- **Cuándo:** Fase 2 del producto, una vez validado el emisor.

## Multi-cuenta / contadores con varios RFC
- **Por qué se difiere:** El MVP opera con un emisor por cuenta.
- **Gancho para reintroducir:** `user_fiscal_profiles` ya es 1:N con `users` y tiene `is_default`. Clerk Organizations habilita el resto sin rediseño.
- **Cuándo:** Cuando llegue el primer contador como cliente.

## Cancelación de CFDI y complementos de pago
- **Por qué se difiere:** El timbrado básico (ingreso) es el flujo que da valor primero. Cancelación y pagos (PPD) son flujos fiscales adicionales.
- **Gancho para reintroducir:** `invoices` ya tiene `cancelled_at` y `status`; Facturapi soporta ambos.
- **Cuándo:** Post-MVP, cuando un emisor lo pida.

## Postgres RLS atado a sesión Clerk
- **Por qué se difiere:** Atar RLS al JWT requiere setear variables de sesión de Postgres por request. Para un solo emisor, el scoping en capa de app (filtrar por `user_id`) es suficiente y más simple.
- **Gancho para reintroducir:** Todas las tablas ya tienen `user_id`; activar RLS es agregar políticas, no rediseñar.
- **Cuándo:** Antes de abrir multi-cuenta (es prerequisito de seguridad de esa fase).

## Custodia permanente del CSD
- **Por qué se difiere:** Guardar `.cer`, `.key` y password del emisor aumenta riesgo y costo de secretos. En el MVP, Facturapi custodia lo necesario para timbrar.
- **Gancho para reintroducir:** `user_csd_certificates` conserva metadata del certificado; si se cambia de PAC, diseñar KMS/envelope encryption.
- **Cuándo:** Solo si el producto necesita operar con otro PAC o firmar directamente.

## Aurora provisionado, RDS Proxy y read replicas
- **Por qué se difiere:** Son útiles con tráfico/concurrencia real, pero encarecen el MVP antes de validar demanda.
- **Gancho para reintroducir:** El SQL es PostgreSQL portable y los Lambdas usan `apps/api/src/lib/db.ts`.
- **Cuándo:** Cuando haya métricas de saturación de conexiones, latencia o volumen.

## App móvil nativa del panel
- **Por qué se difiere:** El panel web responsive cubre el MVP. El emisor opera por WhatsApp, no necesita app.
- **Gancho para reintroducir:** El backend es API-first (Lambda + API Gateway); una app consume las mismas APIs.
- **Cuándo:** Cuando el uso del panel lo justifique.

## Revalidación automática de claves SAT por vigencia
- **Por qué se difiere:** Facturapi rechaza claves fuera de vigencia al timbrar; manejar ese error basta para el MVP.
- **Gancho para reintroducir:** `catalog_items.sat_key_validated_at` ya existe para un job futuro.
- **Cuándo:** Si los rechazos por vigencia se vuelven frecuentes.

## Reportes y estadísticas avanzadas en el panel
- **Por qué se difiere:** El MVP muestra historial y balance; dashboards analíticos vienen después.
- **Gancho para reintroducir:** `invoices`, `credit_transactions` y `audit_logs` tienen los datos crudos.
- **Cuándo:** Post-MVP.
