import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg"

/**
 * Pool de conexión a Postgres compartido por las Lambdas.
 *
 * En local lee `DATABASE_URL` / `DATABASE_SSL` de `.env.local`.
 * En AWS, esas variables se inyectan desde Secrets Manager (Phase 00c+); este
 * módulo no conoce el origen, solo el entorno ya resuelto.
 *
 * Toda lógica de acceso a BD vive en `apps/api/src/lib/[entidad].ts` y consume
 * `query` / `withTransaction` desde aquí; los handlers nunca hablan con `pg` directo.
 */

let pool: Pool | undefined

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error("DATABASE_URL no está definido (revisa .env.local o Secrets Manager)")
  }

  const useSsl = process.env.DATABASE_SSL === "true"

  return new Pool({
    connectionString,
    // RDS usa certificados gestionados por AWS; en local no hay SSL.
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  })
}

/** Pool lazy-singleton (se reutiliza entre invocaciones calientes de Lambda). */
export function getPool(): Pool {
  if (!pool) {
    pool = createPool()
  }
  return pool
}

/** Ejecuta una query parametrizada. Nunca interpolar valores en el SQL. */
export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: ReadonlyArray<unknown>,
): Promise<QueryResult<T>> {
  return getPool().query<T>(text, params as unknown[] | undefined)
}

/**
 * Corre `fn` dentro de una transacción (BEGIN/COMMIT/ROLLBACK).
 * Úsalo para consumo de créditos con row locks y demás operaciones atómicas.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect()
  try {
    await client.query("BEGIN")
    const result = await fn(client)
    await client.query("COMMIT")
    return result
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

/** Sanity check de conexión: devuelve true si `SELECT 1` responde. */
export async function healthcheck(): Promise<boolean> {
  const result = await query<{ ok: number }>("SELECT 1 AS ok")
  return result.rows[0]?.ok === 1
}

/** Cierra el pool (tests / scripts; no se usa en Lambda caliente). */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end()
    pool = undefined
  }
}
