import "@/lib/env";

import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "@/db/schema";

/**
 * Koneksi database yang **lazy**.
 *
 * Modul ini tidak membuka koneksi saat di-import. Ini penting: `next build`
 * (mis. di Vercel) meng-import setiap route untuk mengumpulkan metadata, dan
 * kalau koneksi dibuat saat import maka build gagal hanya karena DATABASE_URL
 * belum tersedia. Dengan lazy, build selalu bisa jalan dan kesalahan
 * konfigurasi muncul sebagai respons API yang jelas saat runtime.
 *
 * Neon memerlukan SSL; PostgreSQL lokal tidak. `pg` menangani keduanya,
 * sehingga jalur kode yang sama dipakai di semua lingkungan.
 */

export type Database = ReturnType<typeof createDrizzle>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/** Database pool atau transaksi yang sedang berjalan. */
export type Executor = Database | Tx;

const globalForDb = globalThis as unknown as {
  __finoraPool?: Pool;
  __finoraDb?: Database;
};

function connectionString(): string {
  const connection = process.env.DATABASE_URL;
  if (!connection) {
    throw new Error(
      "DATABASE_URL belum dikonfigurasi. Tambahkan connection string PostgreSQL (Neon) pada environment aplikasi.",
    );
  }
  return connection;
}

function createDrizzle(pool: Pool) {
  return drizzle(pool, { schema });
}

export function getPool(): Pool {
  if (!globalForDb.__finoraPool) {
    const connection = connectionString();
    // Peringatan pg: 'sslmode=require' akan berubah arti di pg v9. Kita kelola SSL
    // secara eksplisit di bawah, jadi parameternya dibuang dari URL.
    const normalized = connection.replace(/([?&])sslmode=[^&]*/g, "$1").replace(/[?&]$/, "");
    const isLocal = /^(postgres(ql)?:\/\/)?[^@]*@?(localhost|127\.0\.0\.1)/.test(normalized);
    globalForDb.__finoraPool = new Pool({
      connectionString: normalized,
      max: Number(process.env.PG_POOL_MAX ?? (isLocal ? 3 : 5)),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 15_000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }
  return globalForDb.__finoraPool;
}

export function getDb(): Database {
  if (!globalForDb.__finoraDb) {
    globalForDb.__finoraDb = createDrizzle(getPool());
  }
  return globalForDb.__finoraDb;
}

/** Koneksi dibuka pada pemanggilan pertama (mis. `db.select(...)`). */
export const db = new Proxy({} as Database, {
  get(_target, property, receiver) {
    const instance = getDb() as unknown as Record<string | symbol, unknown>;
    const value = Reflect.get(instance, property, receiver);
    return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(instance) : value;
  },
});

/** Penutup pool — dipakai pengujian agar proses berhenti dengan bersih. */
export const pool = {
  async end(): Promise<void> {
    const existing = globalForDb.__finoraPool;
    globalForDb.__finoraPool = undefined;
    globalForDb.__finoraDb = undefined;
    await existing?.end().catch(() => undefined);
  },
};

export { schema };
