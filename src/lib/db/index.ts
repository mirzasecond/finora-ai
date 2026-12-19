import "@/lib/env";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "@/db/schema";

/**
 * Single pooled connection for the whole server process.
 *
 * Neon requires SSL; a local development server (PGlite wire protocol) does
 * not. `pg` handles both, so the same code path is used everywhere.
 */
const globalForDb = globalThis as unknown as {
  __finoraPool?: Pool;
};

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not configured. Add your Neon PostgreSQL connection string to the environment.",
    );
  }

  const isLocal = /^(postgres(ql)?:\/\/)?[^@]*@?(localhost|127\.0\.0\.1)/.test(connectionString);
  return new Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX ?? (isLocal ? 1 : 5)),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    ssl: isLocal || /sslmode=disable/.test(connectionString) ? undefined : { rejectUnauthorized: false },
  });
}

export const pool = globalForDb.__finoraPool ?? createPool();
if (!globalForDb.__finoraPool) globalForDb.__finoraPool = pool;

export const db = drizzle(pool, { schema });

export type Database = typeof db;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Either the pooled database or an open transaction. */
export type Executor = Database | Tx;

export { schema };
