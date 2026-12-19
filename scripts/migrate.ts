/**
 * Applies every pending SQL migration from ./drizzle.
 *   npm run db:migrate
 */
import { config as loadEnv } from "dotenv";

import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

// Urutan pembacaan: environment proses → .env.local (hasil `vercel env pull`) → .env
loadEnv({ path: ".env.local", quiet: true });
loadEnv({ quiet: true });

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL tidak ada. Set variabel ini atau jalankan `vercel env pull .env.local`.");

  const isLocal = /localhost|127\.0\.0\.1/.test(url);
  const pool = new Pool({
    connectionString: url,
    max: 2,
    ssl: isLocal || /sslmode=disable/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  const db = drizzle(pool);
  await migrate(db, { migrationsFolder: "./drizzle" });
  await pool.end();
  console.log("[migrate] all migrations applied");
}

main().catch((error) => {
  console.error("[migrate] failed", error);
  process.exit(1);
});
