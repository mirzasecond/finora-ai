/**
 * Menghapus sisa data uji di produksi: semua akun @finora.test dan berkas
 * bukti yatim di Vercel Blob.
 *
 *   node scripts/cleanup-production.mjs .env.vercel.local
 */
import { readFileSync } from "node:fs";
import { Client } from "pg";
import { list, del } from "@vercel/blob";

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

const client = new Client({
  connectionString: env.DATABASE_URL.replace(/([?&])sslmode=[^&]*/g, "$1").replace(/[?&]$/, ""),
  ssl: { rejectUnauthorized: false },
});

await client.connect();

const accounts = await client.query("select email from users order by 1");
console.log(
  `akun tersisa: ${accounts.rowCount ? accounts.rows.map((row) => row.email).join(", ") : "(kosong)"}`,
);
const deleted = await client.query("delete from users where email like '%@finora.test' returning email");
console.log(`akun uji dihapus: ${deleted.rowCount}`);

const counts = await client.query(
  "select (select count(*) from users)::int users, (select count(*) from receipts)::int receipts, (select count(*) from transactions)::int transactions, (select count(*) from wallets)::int wallets",
);
console.log(
  `sisa data: ${counts.rows[0].users} akun · ${counts.rows[0].wallets} dompet · ${counts.rows[0].transactions} transaksi · ${counts.rows[0].receipts} bukti`,
);

await client.end();

if (!env.BLOB_READ_WRITE_TOKEN) {
  console.log("blob: token tidak tersedia — dilewati (aman, tidak ada yang dihapus)");
} else {
  // AMAN: hanya berkas yang TIDAK direferensikan tabel receipts yang dihapus.
  // Berkas milik pengguna asli tidak pernah disentuh.
  const db = new Client({
    connectionString: env.DATABASE_URL.replace(/([?&])sslmode=[^&]*/g, "$1").replace(/[?&]$/, ""),
    ssl: { rejectUnauthorized: false },
  });
  await db.connect();
  const referenced = new Set(
    (await db.query("select file_key from receipts")).rows.map((row) => row.file_key as string),
  );
  await db.end();

  const blobs = await list({ token: env.BLOB_READ_WRITE_TOKEN });
  const orphans = blobs.blobs.filter((blob) => !referenced.has(blob.pathname));
  console.log(`blob: ${blobs.blobs.length} berkas, ${orphans.length} yatim`);
  if (orphans.length) {
    await del(
      orphans.map((blob) => blob.url),
      { token: env.BLOB_READ_WRITE_TOKEN },
    );
    console.log(`berkas yatim dihapus: ${orphans.length}`);
  }
}
