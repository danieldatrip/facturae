// Runner de migraciones SQL para Facturae.
//
//   node packages/db/src/migrate.mjs           -> aplica las migraciones pendientes
//   node packages/db/src/migrate.mjs --status  -> lista aplicadas vs pendientes
//
// Cada archivo migrations/NNN_*.sql se aplica una sola vez, en orden, dentro de
// su propia transacción, y se registra en la tabla schema_migrations.
// Lee DATABASE_URL / DATABASE_SSL de .env.local (sin dependencia de dotenv).

import { readdir, readFile } from "node:fs/promises"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"

const __dirname = dirname(fileURLToPath(import.meta.url))
const dbRoot = resolve(__dirname, "..")           // packages/db
const repoRoot = resolve(dbRoot, "..", "..")      // raíz del monorepo
const migrationsDir = join(dbRoot, "migrations")

/** Carga variables de .env.local al process.env si no están ya definidas. */
function loadEnvLocal() {
  const envPath = join(repoRoot, ".env.local")
  if (!existsSync(envPath)) return
  const raw = readFileSync(envPath, "utf8")
  for (const line of raw.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    const value = trimmed.slice(eq + 1).trim()
    if (!(key in process.env)) process.env[key] = value
  }
}

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version    text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `)
}

async function appliedVersions(client) {
  const { rows } = await client.query("SELECT version FROM schema_migrations")
  return new Set(rows.map((r) => r.version))
}

async function listMigrationFiles() {
  const files = await readdir(migrationsDir)
  return files.filter((f) => f.endsWith(".sql")).sort()
}

async function main() {
  loadEnvLocal()
  const statusOnly = process.argv.includes("--status")

  if (!process.env.DATABASE_URL) {
    console.error("✗ DATABASE_URL no está definido (revisa .env.local)")
    process.exit(1)
  }

  const client = new pg.Client({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  })
  await client.connect()

  try {
    await ensureMigrationsTable(client)
    const applied = await appliedVersions(client)
    const files = await listMigrationFiles()

    if (statusOnly) {
      console.log("Migraciones:")
      for (const file of files) {
        console.log(`  ${applied.has(file) ? "✓ aplicada " : "· pendiente"}  ${file}`)
      }
      return
    }

    const pending = files.filter((f) => !applied.has(f))
    if (pending.length === 0) {
      console.log("✓ Sin migraciones pendientes.")
      return
    }

    for (const file of pending) {
      const sql = await readFile(join(migrationsDir, file), "utf8")
      process.stdout.write(`→ aplicando ${file} ... `)
      try {
        await client.query("BEGIN")
        await client.query(sql)
        await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file])
        await client.query("COMMIT")
        console.log("ok")
      } catch (error) {
        await client.query("ROLLBACK")
        console.log("ERROR")
        throw error
      }
    }
    console.log(`✓ ${pending.length} migración(es) aplicada(s).`)
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
