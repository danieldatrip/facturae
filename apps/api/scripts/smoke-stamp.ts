/**
 * Phase 00e — Smoke test de timbrado contra Facturapi sandbox.
 *
 * CÓDIGO DESECHABLE: script de un solo uso, FUERA del runtime de producción.
 * Excepción consciente a la regla de wrappers de _rules.md: no es handler ni lib;
 * llama a la API REST de Facturapi directo con fetch para poder capturar los
 * cuerpos de error VERBATIM (el SDK los envuelve). El wrapper real
 * (apps/api/src/lib/facturapi.ts) llega en Phase 05, no aquí.
 *
 * Uso (desde la raíz del repo):
 *   npx tsx apps/api/scripts/smoke-stamp.ts                      # caso feliz
 *   npx tsx apps/api/scripts/smoke-stamp.ts --case=bad-rfc       # RFC receptor malformado
 *   npx tsx apps/api/scripts/smoke-stamp.ts --case=bad-product-key  # ClaveProdServ inexistente
 *   npx tsx apps/api/scripts/smoke-stamp.ts --case=bad-uso       # régimen 601 + uso D01 (OJO: sandbox NO lo rechaza)
 *   npx tsx apps/api/scripts/smoke-stamp.ts --case=bad-uso-616   # régimen 616 + uso G03 (OJO: sandbox NO lo rechaza)
 *   npx tsx apps/api/scripts/smoke-stamp.ts --case=bad-uso-enum  # uso fuera del catálogo (sí rechaza: not_allowed)
 *
 * Taxonomía observada de errores: docs/design/facturapi-errors.md
 *
 * Lee FACTURAPI_API_KEY (test mode, sk_test_...) de .env.local en la raíz.
 * Caso feliz: timbra un CFDI 4.0 de ingreso mínimo, imprime el UUID fiscal y
 * descarga XML+PDF a apps/api/scripts/out/. Solo datos de prueba; nada toca BD/S3.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPT_DIR, '../../..');
const OUT_DIR = join(SCRIPT_DIR, 'out');
const BASE_URL = 'https://www.facturapi.io/v2';

// --- llave sandbox desde .env.local (raíz), sin dependencias ---
function readEnvLocal(name: string): string {
  const raw = readFileSync(join(REPO_ROOT, '.env.local'), 'utf8');
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) === name) return trimmed.slice(eq + 1).trim();
  }
  return '';
}

const apiKey = readEnvLocal('FACTURAPI_API_KEY');
if (!apiKey) {
  console.error('FALTA FACTURAPI_API_KEY en .env.local (raíz del repo).');
  process.exit(1);
}
if (!apiKey.startsWith('sk_test_')) {
  // Guardia dura: este script SOLO timbra en sandbox. Nunca con llave live.
  console.error('FACTURAPI_API_KEY no es de test mode (sk_test_...). Abortando para no timbrar en vivo.');
  process.exit(1);
}

async function api(path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });
}

// --- payload mínimo CFDI 4.0 ingreso, SOLO datos de prueba ---
// Receptor: cliente genérico del quickstart de Facturapi (sandbox lo acepta).
// Concepto: 1 servicio, precio 100.00 SIN impuestos incluidos + IVA 16% trasladado
// (claves SAT válidas: 84111506 = servicios de facturación, E48 = unidad de servicio).
const basePayload = {
  customer: {
    legal_name: 'Dunder Mifflin',
    email: 'email@example.com',
    tax_id: 'ABC101010111',
    tax_system: '601',
    address: { zip: '85900' },
  },
  items: [
    {
      quantity: 1,
      product: {
        description: 'Servicio de prueba smoke-stamp (Phase 00e)',
        product_key: '84111506',
        unit_key: 'E48',
        price: 100.0,
        tax_included: false,
        taxes: [{ type: 'IVA', rate: 0.16 }],
      },
    },
  ],
  use: 'G03',
  payment_form: '03',
  payment_method: 'PUE',
};

type ErrorCase = 'bad-rfc' | 'bad-product-key' | 'bad-uso' | 'bad-uso-616' | 'bad-uso-enum';

function buildPayload(errorCase?: ErrorCase) {
  const p = structuredClone(basePayload);
  switch (errorCase) {
    case 'bad-rfc':
      p.customer.tax_id = 'XXX!!!000AAA'; // RFC malformado a propósito
      break;
    case 'bad-product-key':
      p.items[0].product.product_key = '99999999'; // ClaveProdServ inexistente
      break;
    case 'bad-uso':
      p.use = 'D01'; // uso de persona física, incompatible con régimen 601 (moral)
      break;
    case 'bad-uso-616':
      p.customer.tax_system = '616'; // sin obligaciones fiscales: solo admite uso S01
      p.use = 'G03';
      break;
    case 'bad-uso-enum':
      p.use = 'Z99'; // clave de uso CFDI inexistente en el catálogo del SAT
      break;
  }
  return p;
}

async function happyPath(): Promise<void> {
  console.log('Timbrando CFDI 4.0 de ingreso mínimo en sandbox...');
  const res = await api('/invoices', { method: 'POST', body: JSON.stringify(buildPayload()) });
  const bodyText = await res.text();
  if (!res.ok) {
    console.error(`FALLÓ el timbrado (HTTP ${res.status}). Cuerpo verbatim:`);
    console.error(bodyText);
    process.exit(1);
  }
  const invoice = JSON.parse(bodyText);
  console.log('--- TIMBRADO EXITOSO ---');
  console.log(`UUID fiscal (folio fiscal): ${invoice.uuid}`);
  console.log(`facturapi_invoice_id:       ${invoice.id}`);
  console.log(`status:                     ${invoice.status}`);
  console.log(`serie/folio:                ${invoice.series ?? '(s/serie)'} / ${invoice.folio_number}`);
  console.log(`total:                      ${invoice.total} ${invoice.currency ?? 'MXN'}`);
  console.log(`livemode:                   ${invoice.livemode}`);

  mkdirSync(OUT_DIR, { recursive: true });
  for (const ext of ['xml', 'pdf'] as const) {
    const dl = await api(`/invoices/${invoice.id}/${ext}`);
    if (!dl.ok) {
      console.error(`FALLÓ la descarga del ${ext.toUpperCase()} (HTTP ${dl.status}): ${await dl.text()}`);
      process.exit(1);
    }
    const buf = Buffer.from(await dl.arrayBuffer());
    const file = join(OUT_DIR, `cfdi-${invoice.uuid}.${ext}`);
    writeFileSync(file, buf);
    if (buf.length === 0) {
      console.error(`El ${ext.toUpperCase()} descargado pesa 0 bytes: ${file}`);
      process.exit(1);
    }
    console.log(`descargado: ${file} (${buf.length} bytes)`);
  }
  console.log('SMOKE STAMP OK');
}

async function errorCase(name: ErrorCase): Promise<void> {
  console.log(`Forzando caso de error "${name}" contra sandbox...`);
  const res = await api('/invoices', { method: 'POST', body: JSON.stringify(buildPayload(name)) });
  const bodyText = await res.text();
  if (res.ok) {
    const invoice = JSON.parse(bodyText);
    console.error(`INESPERADO: el caso "${name}" timbró en vez de fallar (uuid ${invoice.uuid}).`);
    process.exit(1);
  }
  // Cuerpo VERBATIM para pegar en docs/design/facturapi-errors.md
  console.log(`=== caso: ${name} ===`);
  console.log(`HTTP ${res.status}`);
  console.log(bodyText);
}

const caseArg = process.argv.find((a) => a.startsWith('--case='))?.slice('--case='.length);
const validCases: ErrorCase[] = ['bad-rfc', 'bad-product-key', 'bad-uso', 'bad-uso-616', 'bad-uso-enum'];

if (!caseArg) {
  await happyPath();
} else if (validCases.includes(caseArg as ErrorCase)) {
  await errorCase(caseArg as ErrorCase);
} else {
  console.error(`Caso desconocido "${caseArg}". Válidos: ${validCases.join(', ')} (o sin flag para el caso feliz).`);
  process.exit(1);
}
