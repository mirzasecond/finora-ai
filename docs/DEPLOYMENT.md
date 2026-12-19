# Deploy ke Neon + Vercel

Aplikasi ini siap deploy ke Vercel dengan database Neon PostgreSQL. Semua langkah di bawah dijalankan
**dengan kredensial akun Anda** — tidak ada kredensial yang disimpan di repositori.

## 1. Neon PostgreSQL

1. Buat project Neon (region terdekat, mis. Singapore `ap-southeast-1`).
2. Salin **pooled connection string** dari dashboard Neon:
   `postgresql://<user>:<password>@ep-xxx-pooler.<region>.aws.neon.tech/<db>?sslmode=require`
3. Terapkan migrasi (dari mesin lokal/CI yang memiliki akses jaringan ke Neon):

   ```bash
   DATABASE_URL="postgresql://…neon…" npm run db:migrate
   ```

   Migrasi bersifat aditif (generate + apply); tidak ada operasi destruktif pada tabel yang sudah ada.

4. Verifikasi tabel:

   ```bash
   DATABASE_URL="postgresql://…neon…" npm run db:studio
   ```

## 2. Vercel Blob (penyimpanan bukti privat)

1. Di project Vercel: **Storage → Create → Blob**.
2. Salin `BLOB_READ_WRITE_TOKEN` ke Environment Variables.
3. Tanpa token ini, aplikasi jatuh ke penyimpanan disk lokal (hanya cocok untuk dev).

## 3. Environment Variables di Vercel

| Key | Nilai |
| --- | --- |
| `DATABASE_URL` | connection string Neon (pooled) |
| `BETTER_AUTH_SECRET` | `openssl rand -base64 32` |
| `NEXT_PUBLIC_APP_URL` | `https://<project>.vercel.app` (atau domain kustom) |
| `OPENAI_API_KEY` | kunci OpenAI (opsional, untuk AI Vision & narasi) |
| `OPENAI_VISION_MODEL` | mis. `gpt-4.1-mini` |
| `OPENAI_ASSISTANT_MODEL` | mis. `gpt-4.1-mini` |
| `BLOB_READ_WRITE_TOKEN` | token Vercel Blob |
| `RESEND_API_KEY`, `MAIL_FROM` | opsional, untuk email reset password |
| `MAX_RECEIPT_MB` | opsional, default `12` |

`NEXT_PUBLIC_APP_URL` harus sama dengan origin yang dipakai pengguna; Better Auth menolak permintaan
dari origin lain (`trustedOrigins`).

## 4. Deploy

```bash
vercel link
vercel env pull            # opsional, untuk memeriksa variabel
vercel --prod
```

Build produksi dijalankan oleh Vercel (`next build`). Migrasi **tidak** dijalankan otomatis pada build —
jalankan langkah 1.3 setiap kali ada migrasi baru, agar deploy tidak pernah mengubah skema tanpa kendali.

## 5. Pemeriksaan pasca-deploy

1. `https://<domain>/login` terbuka dan tema gelap termuat.
2. Daftar akun baru → wizard onboarding → dasbor kosong dengan ajakan membuat dompet.
3. Buat dompet, catat pemasukan & pengeluaran, pastikan Total Saldo berubah sesuai hitungan.
4. Unggah struk dari menu **Pindai AI** → bukti tampil, isian bisa dikoreksi, **Konfirmasi & simpan** membuat transaksi.
   (Tanpa `OPENAI_API_KEY`, halaman menyatakan AI belum aktif dan isian diisi manual.)
5. Buka **Laporan** → ekspor PDF/Excel berhasil.
6. Buka **Pengaturan → Data** → Backup JSON terunduh.

## 6. Operasional

- **Tagihan berulang**: `runAutoGeneration` dijalankan idempoten setiap kali aplikasi dibuka (satu per
  aturan+periode). Untuk kepastian harian, tambahkan Vercel Cron yang memanggil endpoint apa pun agar
  layout dibuka, atau jadwalkan `POST /api/recurring` per aturan.
- **Rotasi kredensial**: ganti `BETTER_AUTH_SECRET` akan mengakhiri semua sesi aktif.
- **Backup**: gunakan ekspor JSON di Pengaturan, atau `pg_dump` dari Neon.
- **Log**: `vercel logs` / dashboard Vercel; error server juga tercatat di konsol.

## 7. Kalau tidak memakai Vercel

Aplikasi ini hanya membutuhkan Node.js 20+, PostgreSQL (Neon atau lainnya), dan penyimpanan objek
kompatibel untuk bukti. Jalankan `npm run build && npm start` di belakang reverse proxy dengan HTTPS;
set `NEXT_PUBLIC_APP_URL` ke URL publik agar cookie sesi dan CORS Better Auth benar.


---

## 9. Catatan deploy yang sudah diuji (Vercel + Neon)

Alur ini benar-benar dijalankan pada project `racing-poplar-ks2ai1g` dan hasilnya diverifikasi
dengan 49 uji end-to-end ke URL produksi.

```bash
vercel login                       # device flow (kode di browser)
vercel link --yes --project <nama-project>
vercel storage create finora-receipts --type blob --access private
vercel storage connect finora-receipts --auth token --add-rw-token -e production --yes
printf '%s' "$(openssl rand -base64 32)" | vercel env add BETTER_AUTH_SECRET production
vercel env pull .env.local --environment=production
npm run db:migrate                 # memakai DATABASE_URL dari env produksi
vercel --prod --yes
npm run smoke -- https://<domain-produksi>   # verifikasi nyata, bukan asumsi
```

### Hal yang sering menggagalkan deploy Next.js + OCR di Vercel

| Gejala | Penyebab | Solusi yang dipakai |
| --- | --- | --- |
| Build gagal: `DATABASE_URL is required` | modul DB membuat koneksi saat import | pool koneksi **lazy** (`src/lib/db/index.ts`) |
| Semua 401 / 302 ke SSO | Deployment Protection aktif pada project hasil claim | matikan Vercel Authentication (`scripts/disable-deployment-protection.mjs`) |
| `403 INVALID_ORIGIN` saat daftar/masuk | origin tidak dipercaya | `trustedOrigins()` membaca `NEXT_PUBLIC_APP_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL` |
| `Cannot find module '..'` lalu 504 | paket `tesseract.js` tidak disalin utuh ke fungsi | `outputFileTracingIncludes` + `functions[].includeFiles` |
| `Cannot find module 'bmp-js'` | dependensi internal OCR tidak ikut | seluruh dependensi tesseract.js ikut disalin |
| EACCES saat unggah bukti | filesystem read-only | Vercel Blob (privat) + fallback `/tmp` dengan pesan jelas |
| Model OCR lambat pada permintaan pertama | cache model hilang saat cold start | `OCR_TIMEOUT_MS` + pesan manual entry, model di-cache di `/tmp` |

### Membuat skema tanpa CLI (mis. dari ponsel)

`finora-schema-bootstrap.sql` berisi seluruh DDL migrasi 0000 + penanda migrasi, sudah diuji
pada database kosong (20 tabel, enum, index, constraint, uji tulis). Tempel isinya ke Neon
SQL Editor lalu jalankan.

### Membersihkan data uji produksi

```bash
node scripts/cleanup-test-accounts.mjs .env.vercel.local
```
