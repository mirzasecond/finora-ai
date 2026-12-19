/**
 * Verifikasi berkas bootstrap: jalankan ke database KOSONG, pastikan skema
 * lengkap dan migrasi tercatat, lalu hapus database uji.
 *
 *   npx tsx scripts/verify-bootstrap.ts
 */
import { readFileSync } from "node:fs";
import { Client } from "pg";

const ADMIN = process.env.ADMIN_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:55432/postgres";
const TEST_DB = "finora_bootstrap_check";

async function main() {
  const sql = readFileSync("finora-schema-bootstrap.sql", "utf8");
  const admin = new Client({ connectionString: ADMIN });
  await admin.connect();

  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
  await admin.query(`CREATE DATABASE ${TEST_DB}`);

  const test = new Client({ connectionString: ADMIN.replace(/\/[^/]+$/, `/${TEST_DB}`) });
  await test.connect();

  const started = Date.now();
  await test.query(sql);
  console.log(`✔ bootstrap dijalankan (${Date.now() - started} ms)`);

  const tables = await test.query<{ table_name: string }>(
    "select table_name from information_schema.tables where table_schema = 'public' order by 1",
  );
  const enums = await test.query<{ count: string }>(
    "select count(*)::text as count from pg_type t join pg_enum e on e.enumtypid = t.oid",
  );
  const checks = await test.query<{ count: string }>(
    "select count(*)::text as count from information_schema.table_constraints where constraint_type = 'CHECK'",
  );
  const journal = await test.query<{ count: string }>('select count(*)::text as count from drizzle."__drizzle_migrations"');

  console.log(`  tabel   : ${tables.rowCount}`);
  console.log(`  enum    : ${enums.rows[0].count}`);
  console.log(`  check   : ${checks.rows[0].count}`);
  console.log(`  journal : ${journal.rows[0].count} migrasi tercatat`);

  // Uji tulis/tinggal akun → pastikan FK + insert benar-benar berfungsi.
  const user = await test.query<{ id: string }>(
    "insert into users (name, email) values ('Bootstrap Check', 'boot-check@finora.test') returning id",
  );
  await test.query("insert into profiles (user_id, full_name) values ($1, 'Bootstrap Check')", [user.rows[0].id]);
  await test.query("insert into user_settings (user_id) values ($1)", [user.rows[0].id]);
  await test.query(
    "insert into wallets (user_id, name, type, opening_balance) values ($1, 'Dompet', 'cash', 1000.00)",
    [user.rows[0].id],
  );
  const tx = await test.query<{ id: string }>(
    `insert into transactions (user_id, type, amount, wallet_id, occurred_at)
     values ($1, 'expense', 1000.00, (select id from wallets where user_id = $1), '2026-12-18T01:00:00Z')
     returning id`,
    [user.rows[0].id],
  );
  console.log(`  uji tulis: user + dompet + transaksi (${tx.rows[0].id.slice(0, 8)}…) berhasil`);

  await test.end();
  await admin.query(`DROP DATABASE ${TEST_DB}`);
  await admin.end();

  const expected = 20;
  if (tables.rowCount !== expected) {
    throw new Error(`Jumlah tabel tidak sesuai: ${tables.rowCount} (harusnya ${expected})`);
  }
  console.log("\n✔ bootstrap VALID: siap dipakai di Neon.");
}

main().catch((error) => {
  console.error("✗ bootstrap GAGAL:", error instanceof Error ? error.message : error);
  process.exit(1);
});
