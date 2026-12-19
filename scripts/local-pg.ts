/**
 * Local PostgreSQL server for development/testing.
 *
 * Production uses Neon PostgreSQL via DATABASE_URL. When a real Neon database
 * is unavailable (offline dev, CI), this script boots an embedded PostgreSQL
 * cluster on 127.0.0.1 so the app can be exercised end-to-end against a real
 * PostgreSQL engine — same driver, same SQL, same migrations.
 *
 *   npx tsx scripts/local-pg.ts [--port 55432] [--dir .pgdata]
 */
import EmbeddedPostgres from "embedded-postgres";
import path from "node:path";
import { existsSync, mkdirSync, readdirSync } from "node:fs";

const args = process.argv.slice(2);
const getArg = (name: string, fallback: string) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const port = Number(getArg("port", "55432"));
const dataDir = path.resolve(process.cwd(), getArg("dir", ".pgdata"));
const database = getArg("database", "finora");

async function main() {
  const initialised = existsSync(dataDir) && readdirSync(dataDir).length > 0;
  mkdirSync(dataDir, { recursive: true });

  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: true,
    onLog: () => undefined,
  });

  if (!initialised) await pg.initialise();
  await pg.start();

  try {
    await pg.createDatabase(database);
    console.log(`[local-pg] database "${database}" created`);
  } catch {
    // Already exists — fine.
  }

  console.log(`[local-pg] PostgreSQL listening on 127.0.0.1:${port} (data: ${dataDir})`);
  console.log(
    `[local-pg] DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:${port}/${database}`,
  );

  const shutdown = async () => {
    console.log("[local-pg] shutting down");
    await pg.stop().catch(() => undefined);
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((error) => {
  console.error("[local-pg] fatal", error);
  process.exit(1);
});
