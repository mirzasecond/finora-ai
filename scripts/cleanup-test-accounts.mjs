/**
 * Membersihkan data akun uji yang dibuat pengujian end-to-end dari database
 * produksi. Hanya menghapus akun dengan pola email uji yang dikenal.
 *
 *   node scripts/cleanup-test-accounts.mjs .env.vercel.local
 */
import { readFileSync } from "node:fs";
import { Client } from "pg";

const envFile = process.argv[2] ?? ".env.vercel.local";
const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split("\n")
    .filter((line) => line.includes("="))
    .map((line) => {
      const index = line.indexOf("=");
      return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^"|"$/g, "")];
    }),
);

const connection = env.DATABASE_URL;
if (!connection) throw new Error(`DATABASE_URL tidak ditemukan di ${envFile}`);

const PATTERNS = ["smoke-%@finora.test", "probe-%@finora.test", "verifikasi-%@finora.test", "cek%@finora.test", "boot-check@finora.test"];

const client = new Client({
  connectionString: connection.replace(/([?&])sslmode=[^&]*/g, "$1").replace(/[?&]$/, ""),
  ssl: { rejectUnauthorized: false },
});

await client.connect();

const found = await client.query("select id, email from users where email like any($1::text[])", [PATTERNS]);
console.log(`akun uji ditemukan: ${found.rowCount}`);

if (found.rowCount) {
  const ids = found.rows.map((row) => row.id);
  const deleted = await client.query("delete from users where id = any($1::uuid[]) returning email", [ids]);
  console.log(`dihapus: ${deleted.rowCount}`);
  for (const row of deleted.rows) console.log(`  - ${row.email}`);
}

const remaining = await client.query("select count(*)::int as users from users");
const receipts = await client.query("select count(*)::int as receipts from receipts");
console.log(`sisa: ${remaining.rows[0].users} akun, ${receipts.rows[0].receipts} bukti (dokumen uji terhapus bersama akunnya)`);

await client.end();
