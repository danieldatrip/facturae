# Glosario — Facturae

Definiciones de la jerga fiscal mexicana y del dominio que aparecen repartidas por los 16
documentos de fases y diseño. Pensado para alguien que sabe de software pero NO de derecho
fiscal mexicano. Donde es útil, se anota dónde aparece el término en el esquema de BD o en el flujo.

Enlazado desde `_rules.md`. Términos en orden alfabético-ish, agrupados por cercanía de concepto.

---

## Conceptos fiscales base

**CFDI 4.0** — Comprobante Fiscal Digital por Internet, versión 4.0. Es la factura electrónica
oficial de México: un XML con estructura definida por el SAT que ampara una operación (venta,
servicio, etc.). "Hacer una factura" = generar y timbrar un CFDI. Todo el producto gira alrededor
de producir CFDIs válidos. La entidad central es `invoices`.

**SAT** — Servicio de Administración Tributaria: la autoridad fiscal de México (el equivalente al
IRS de EE. UU.). Define el formato del CFDI, los catálogos de claves, los regímenes y valida los
comprobantes. Nadie habla con el SAT directo: se pasa por un PAC.

**PAC** — Proveedor Autorizado de Certificación. Empresa autorizada por el SAT para validar y
"timbrar" (sellar) los CFDI en nombre de los contribuyentes. En Facturae, el PAC es **Facturapi**.
El código nunca habla con el SAT; habla con el PAC.

**Facturapi** — El PAC/servicio que usamos para timbrar. Es la única vía para generar CFDIs
válidos. Se consume solo desde el wrapper `apps/api/src/lib/facturapi.ts` (los handlers nunca
llaman su SDK directo).

**organización (de Facturapi)** — Dentro de Facturapi, cada emisor es una "organización": entidad
que guarda los datos fiscales y los certificados (CSD) necesarios para timbrar. En el onboarding
(Phase 01) creamos la organización del emisor y guardamos su `facturapi_organization_id` en
`user_fiscal_profiles`. Como el MVP es un emisor por cuenta, hay una organización por cuenta.

**timbrado / timbrar** — Acto de enviar el CFDI al PAC para que lo selle y lo registre ante el
SAT. Un CFDI "timbrado" es una factura oficialmente válida; antes de timbrar es solo un borrador.
Es el corazón del producto. La máquina de estados recuperable es:
`draft → stamping → stamped → stamp_failed → delivery_failed → cancelled` (este último, futuro).

**UUID fiscal (folio fiscal)** — Identificador único que el SAT/PAC asigna a cada CFDI al
timbrarlo (un UUID estilo `XXXXXXXX-...`). Es el "número oficial" de la factura ante el SAT. OJO:
NO es el `id uuid` de la tabla `invoices` (ese es interno nuestro). Se guarda en `invoices.uuid_fiscal`
y solo existe después de un timbrado exitoso.

---

## Actores

**emisor** — Quien emite la factura: nuestro usuario, el que vende y cobra. En el MVP hay un solo
emisor por cuenta. Modelado como `users` + sus datos fiscales en `user_fiscal_profiles`.

**receptor** — Quien recibe la factura: el cliente del emisor (a quién se le factura). Modelado en
`clients`. El "flujo del receptor" (que un receptor escanee un QR para pedir su factura) está
diferido a v2 (ver `_exclusions.md`).

**RFC** — Registro Federal de Contribuyentes: la clave fiscal única de cada persona o empresa en
México (análogo a un Tax ID / EIN). Toda factura lleva el RFC del emisor y el del receptor. Aparece
en `user_fiscal_profiles` (emisor) y en `clients` (receptor).

---

## Identidad fiscal y certificados

**CSF (Constancia de Situación Fiscal)** — Documento PDF que el SAT emite y que resume los datos
fiscales de un contribuyente: RFC, nombre/razón social, régimen fiscal, código postal del domicilio
fiscal. En el onboarding, el emisor sube su CSF y la IA extrae estos datos para llenar
`user_fiscal_profiles`. También se usa para dar de alta clientes. Las extracciones se registran en
`constancia_extractions`.

**CSD (Certificado de Sello Digital)** — El "sello/firma" digital del emisor ante el SAT: un trío
de archivos `.cer` + `.key` + password. Sirve para firmar/sellar los CFDI. Es material sensible:
en Facturae se usa de forma **temporal** durante el onboarding para configurarlo en Facturapi y
**no se conserva** después. La BD solo guarda metadata (serie, expiración, status) en
`user_csd_certificates`; nunca los archivos ni el password (ver reglas de secretos en `_rules.md`).

**régimen fiscal (tax_regime)** — Categoría tributaria bajo la que opera el contribuyente
(p. ej. "Sueldos y salarios", "Personas físicas con actividad empresarial", "Régimen Simplificado
de Confianza"). El SAT lo expresa con una clave numérica. Determina qué impuestos y reglas aplican.
Se guarda como `tax_regime` en `user_fiscal_profiles` (emisor) y en `clients` (receptor).

**uso de CFDI (UsoCFDI)** — Clave que indica para qué usará el receptor la factura (p. ej. "Gastos
en general", "Adquisición de mercancías"). El receptor declara este uso; debe ser compatible con su
régimen. Se captura por cliente/factura y se envía a Facturapi al timbrar.

---

## Claves y catálogos del SAT

**clave SAT** — Término general para los códigos de los catálogos oficiales del SAT que un CFDI debe
incluir. En Facturae NO se hospeda el catálogo completo (≈55k claves): se buscan en vivo vía
Facturapi (Phase 03). Las dos que más importan por línea de factura:

  - **ClaveProdServ (`sat_product_key`)** — Clave de producto o servicio: identifica QUÉ se está
    facturando (un "SKU oficial" del SAT). Se elige por ítem del catálogo y se guarda en
    `catalog_items.sat_product_key` (y en `invoice_items`).

  - **ClaveUnidad (`sat_unit_key`)** — Clave de unidad de medida: en qué unidad se cuenta lo
    facturado (pieza, hora, servicio, kilogramo, etc.). Se guarda en `catalog_items.sat_unit_key`
    (y en `invoice_items`).

**ObjetoImp (`tax_object`)** — "Objeto de impuesto": indica si el concepto facturado es objeto de
impuesto o no (p. ej. "Sí objeto de impuesto", "No objeto de impuesto"). Determina si la línea
lleva traslado de IVA. Se guarda como `tax_object` en `catalog_items` e `invoice_items`.

---

## Impuestos

**IVA** — Impuesto al Valor Agregado: el impuesto al consumo en México (tasa general 16%). Se
agrega ("traslada") al subtotal de las líneas que son objeto de impuesto. Las tasas se guardan como
`numeric(5,4)` (p. ej. `0.1600`), nunca como `float`.

**retenciones** — Impuestos que el receptor retiene al emisor y entera al SAT en su nombre (típico
en servicios profesionales: retención de IVA y/o de ISR). Reducen el total a pagar al emisor. Igual
que el IVA, sus tasas se manejan como `numeric(5,4)`.

---

## Estructura del comprobante

**serie y folio (`series` / `folio`)** — Numeración interna del emisor para sus facturas: la
"serie" es un prefijo opcional (p. ej. `A`, `F`) y el "folio" es el consecutivo. NO confundir con
el UUID fiscal (ese lo asigna el SAT). El consecutivo es por perfil fiscal: hay un índice único
`invoices(user_fiscal_profile_id, series, folio) WHERE deleted_at IS NULL`.

**ingreso (tipo de CFDI)** — Tipo de comprobante que ampara dinero que entra (una venta/cobro). Es
el único tipo de CFDI que emite el MVP. Otros tipos (egreso, pago, traslado) quedan fuera de alcance
por ahora.

**constancia / `constancia_extractions`** — "Constancia" se refiere a la CSF (arriba). La tabla
`constancia_extractions` registra cada extracción de datos hecha por la IA desde un documento
(CSF/PDF): qué proveedor y modelo de IA se usó, el costo, y a qué entidad alimenta vía `target_type`
(`fiscal_profile` → emisor, o `client` → receptor). Es la bitácora de "la IA leyó este documento".

---

## Diferidos (mencionados pero NO en el MVP — ver `_exclusions.md`)

**cancelación de CFDI** — Anular ante el SAT una factura ya timbrada (requiere un flujo fiscal con
sus reglas de aceptación). Diferido. Ya hay gancho: `invoices.status = 'cancelled'` y `cancelled_at`.

**complemento de pago / PPD** — PPD = "Pago en Parcialidades o Diferido". Cuando una factura no se
paga al momento, el SAT exige emitir después un CFDI adicional (el "complemento de pago") que
acredita el cobro. Diferido al MVP; hoy solo se factura el ingreso.

---

## Créditos (modelo de Phase 04)

**crédito** — Unidad de consumo del producto: timbrar una factura cuesta 1 crédito. El emisor
obtiene créditos por suscripción o paquetes (Stripe, Phase 10) o por otorgamiento manual (Phase 04).

**bucket** — Lote de créditos con su propia fecha de expiración (una fila de `credit_packages` con
`credits_remaining` como cache). El balance disponible es la suma de los buckets vigentes. El consumo
es FIFO por expiración: se resta primero del bucket que expira antes, con transacción SQL +
`SELECT ... FOR UPDATE`.

**ledger** — Libro mayor inmutable de movimientos de crédito: la tabla `credit_transactions`. Es la
**fuente de verdad** del balance (los `credits_remaining` de los buckets son solo cache). Cada
movimiento guarda su `balance_after` y un `idempotency_key` versionado por intento de timbrado
(`consume:invoice:{invoiceId}:attempt:{stampingAttempts}` / `refund:invoice:{invoiceId}:attempt:{stampingAttempts}`)
para no descontar/reembolsar dos veces (ver Phase 04/05/08).

---

## Transversal

**idempotencia** — Garantía de que repetir la misma operación no causa efectos duplicados. Crítico
en esta app: un reintento de timbrado no debe generar dos facturas ni descontar dos créditos, y un
webhook reentregado no debe procesarse dos veces. Mecanismos: `invoice.id` como llave de timbrado,
`idempotency_key` en el ledger, y registro de webhooks por `(source, external_event_id)` en
`webhook_events` ANTES de procesar.
