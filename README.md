# FINORA AI — Your Money. Your Intelligence.

Aplikasi manajemen keuangan pribadi berbasis AI: pindai struk/bukti transfer, ekstraksi otomatis dengan AI Vision,
tinjau, konfirmasi — lalu saldo, anggaran, laporan, dan insight diperbarui dari satu ledger yang konsisten.

- **Bahasa**: Indonesia · **Mata uang**: IDR · **Zona waktu**: Asia/Jakarta
- **Stack**: Next.js (App Router, RSC) · TypeScript · Tailwind CSS v4 · Drizzle ORM · Neon PostgreSQL · Better Auth · OpenAI · Vercel Blob
- **Akun**: satu pemilik akun, tetapi **setiap** query dan mutasi divalidasi kepemilikannya (`user_id`) di server.

---

## 1. Status implementasi

| Area | Status | Catatan |
| --- | --- | --- |
| Autentikasi (register, login, logout, reset password, sesi) | ✅ Aktif | Better Auth + tabel `users/sessions/accounts/verifications`; reset password lewat email (Resend) atau outbox DB |
| Onboarding 4 langkah (welcome → profil → dompet → pindai AI) | ✅ Aktif | `/onboarding`, wajib sebelum dasbor |
| Dompet multi-jenis + saldo ledger | ✅ Aktif | Saldo = saldo awal ± transaksi; transfer tidak menggandakan |
| Transaksi (income/expense/transfer) + filter, sortir, ekspor CSV/Excel | ✅ Aktif | `/transactions` |
| Pindai struk & bukti transfer | ✅ Aktif tanpa kunci pihak ketiga | Dua mesin: **lokal** (Tesseract OCR + parser struk Indonesia, default) dan **AI Vision** bila `OPENAI_API_KEY` diisi |
| Deteksi duplikat (hash, merchant+tanggal+nominal, nominal vs transaksi) | ✅ Aktif | Peringatan, bukan auto-hapus |
| Anggaran per kategori + ambang 70/90/100% | ✅ Aktif | Progres dihitung ulang dari transaksi |
| Target tabungan + kontribusi (transfer internal) | ✅ Aktif | Kebutuhan harian/mingguan/bulanan + estimasi selesai |
| Asisten AI | ✅ Aktif deterministik | Angka dari SQL; narasi LLM bila kunci tersedia dan lolos verifikasi angka |
| Laporan bulanan + tren + ekspor PDF/Excel/CSV | ✅ Aktif | `/reports` |
| Skor kesehatan finansial 0–100 transparan | ✅ Aktif | Menyatakan "data belum cukup" bila riwayat kurang |
| Tagihan berulang + pembuatan transaksi anti-duplikat | ✅ Aktif | `/recurring`; auto-generate opsional per aturan |
| Utang & piutang + cicilan | ✅ Aktif | Tidak memengaruhi arus kas sampai dibayar |
| Pusat notifikasi | ✅ Aktif | Anggaran, tagihan, laporan, target tercapai |
| PWA (manifest, service worker, offline shell) | ✅ Aktif | Terdaftar di produksi |
| Ekspor/backup JSON + restore | ✅ Aktif | Restore mengganti data dalam satu transaksi DB |

Ekstraksi dokumen **tidak bergantung pada pihak ketiga**: mesin lokal membaca gambar/PDF di dalam proses aplikasi.
Yang tetap memerlukan kredensial: narasi asisten berbasis LLM (OpenAI, opsional — tanpa kunci asisten menjawab
deterministik dari SQL) dan pengiriman email reset password (Resend). Lihat §9.

---

## 2. Menjalankan secara lokal

```bash
npm install
cp .env.example .env.local          # isi DATABASE_URL & BETTER_AUTH_SECRET
npm run db:migrate                  # menerapkan migrasi ke database
npm run dev                         # http://localhost:3000
```

### Database lokal tanpa Neon (opsional)

Repositori ini menyertakan PostgreSQL tertanam untuk pengembangan offline:

```bash
npm run db:local                    # PostgreSQL 19 di 127.0.0.1:55432 (data: .pgdata)
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/finora npm run db:migrate
```

Jalur produksi tetap Neon: kode hanya memakai `DATABASE_URL` dan driver `pg`, tanpa cabang logika khusus.

### Data demo (opsional, untuk QA visual)

```bash
npm run dev
node scripts/seed-demo.mjs http://127.0.0.1:3000 <email> <password>
```

---

## 3. Variabel lingkungan

| Variabel | Wajib | Fungsi |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Connection string Neon (pooled). Tidak pernah dikirim ke klien. |
| `BETTER_AUTH_SECRET` | ✅ | 32+ karakter acak untuk menandatangani sesi. |
| `NEXT_PUBLIC_APP_URL` | ✅ | URL aplikasi (dipakai Better Auth `trustedOrigins`). |
| `OPENAI_API_KEY` | opsional | Mengaktifkan AI Vision (pengganti mesin lokal) + narasi asisten. |
| `RECEIPT_ENGINE` | opsional | `auto` (default) · `local` (paksa OCR lokal) · `off` (matikan ekstraksi). |
| `OCR_TIMEOUT_MS` | opsional | Batas waktu OCR; default 60 dtk lokal, 35 dtk di Vercel. |
| `PG_POOL_MAX` | opsional | Ukuran pool koneksi; default 3 lokal, 5 produksi. |
| `OCR_LANG` | opsional | Bahasa model OCR lokal, default `ind+eng`. |
| `OCR_CACHE_DIR` | opsional | Lokasi cache model OCR (default `./.storage/tessdata`). |
| `OPENAI_VISION_MODEL` | opsional | Default `gpt-4.1-mini`. |
| `OPENAI_ASSISTANT_MODEL` | opsional | Default `gpt-4.1-mini`. |
| `BLOB_READ_WRITE_TOKEN` | opsional | Menyimpan bukti di Vercel Blob (privat). Tanpa ini: disk lokal (hanya dev). |
| `RESEND_API_KEY`, `MAIL_FROM` | opsional | Pengiriman email reset password. Tanpa ini: tersimpan di tabel `outbox_emails`. |
| `MAX_RECEIPT_MB` | opsional | Batas unggahan bukti (default 12 MB). |
| `AUTH_RATE_LIMIT=off` | opsional | Mematikan rate limit Better Auth (hanya untuk pengujian lokal/CI). |
| `PG_POOL_MAX` | opsional | Ukuran pool `pg` (default 5; 1 saat host lokal). |

`.env.example` hanya berisi placeholder — tidak ada kredensial nyata di repositori.

---

## 4. Struktur proyek

```
src/
  app/
    (auth)/                     # login, register, forgot/reset password
    onboarding/                 # wizard 4 langkah
    (app)/                      # shell terautentikasi (sidebar + topbar + bottom nav)
      dashboard|transactions|scan|wallets|budgets|goals|
      assistant|reports|health|recurring|debts|notifications|settings
    api/                        # route handlers (REST) untuk seluruh mutasi
  components/
    app/ charts/ finance/ ui/ transactions/ scan/ assistant/ settings/ ...
  db/schema/                    # auth.ts, finance.ts, planning.ts, system.ts
  lib/
    ai/openai.ts                # ReceiptScannerService + narasi asisten
    services/                   # wallets, transactions, analytics, goals, recurring,
                                # debts, notifications, health, insights, assistant,
                                # receipts, storage, backup, bootstrap, settings
    money.ts time.ts validation.ts errors.ts api.ts rate-limit.ts auth.ts
scripts/                        # migrate, local-pg, seed-demo, smoke
tests/                          # unit + integrasi database
drizzle/                        # migrasi SQL (otoritatif)
```

---

## 5. Model keuangan (aturan yang diuji)

1. **Saldo dompet** = `opening_balance` + pemasukan − pengeluaran − transfer keluar + transfer masuk.
   Saldo **dihitung dari ledger** (bukan nilai yang disimpan ulang), sehingga tidak mungkin melenceng.
2. **Transfer internal** tidak pernah dihitung sebagai pemasukan atau pengeluaran; total saldo tidak berubah.
3. **Edit/hapus transaksi** otomatis mengubah saldo karena saldo adalah turunan ledger.
4. **Uang disimpan** sebagai `numeric(18,2)`; aritmetika di aplikasi memakai `decimal.js` (tanpa galat floating point).
5. **Batas hari/bulan** memakai Asia/Jakarta: 23:30 WIB 31 Des 2026 masih Desember; 00:30 WIB 1 Jan 2027 masuk Januari.
6. **Kontribusi target tabungan** = transfer ke dompet "Tabungan", bukan pengeluaran; dana darurat tetap terhitung aset.
7. **Anggaran** = transaksi pengeluaran berkategori pada bulan tersebut; ambang 70% (waspada), 90% (kritis), 100% (terlampaui).
8. **Tagihan berulang** menyimpan `(rule_id, periode)` unik → penagihan ganda tidak mungkin terjadi.
9. **Utang/piutang** tidak mengubah arus kas sampai pembayaran dicatat sebagai transaksi.

---

## 6. Alur Pindai AI (Receipt Scanner)

```
unggah → validasi magic-byte & ukuran → hash SHA-256 → simpan privat (Blob/disk)
      → EKSTRAKSI (mesin lokal atau AI Vision) → validasi Zod → deteksi duplikat
      → tinjau + koreksi pengguna → KONFIRMASI → transaksi + metadata bukti
      → saldo, anggaran, notifikasi, laporan, insight diperbarui
```

### Mesin ekstraksi

| Mesin | Kapan dipakai | Cara kerja |
| --- | --- | --- |
| **Lokal (default tanpa kunci)** | Selalu tersedia | Tesseract OCR (WASM, bahasa `ind+eng`) → prapemrosesan gambar (rotate, grayscale, normalise, sharpen, resize) → parser struk Indonesia: nominal, subtotal, PPN/PB1, diskon, merchant, tanggal & jam, metode bayar (QRIS/Tunai/Debit/Kredit/Transfer/e-wallet), nomor referensi, dan item. PDF: lapisan teks via pdf.js, atau halaman dirender lalu di-OCR. |
| **AI Vision (OpenAI)** | Bila `OPENAI_API_KEY` diisi (atau `RECEIPT_ENGINE=openai`) | Model vision dengan *structured output* JSON schema ketat. |

Parser lokal tidak mengarang data: nilai yang tidak ditemukan tetap `null`, field yang lemah dicatat di
`uncertain_fields`, dan tingkat keyakinan dihitung dari kekuatan bukti (kata kunci + konsistensi aritmetika
subtotal+pajak−diskon × kualitas OCR). Bila dokumen bukan struk, hasilnya kosong dan UI menyatakannya.

### Jaminan keamanan alur

- Tidak ada transaksi yang dibuat otomatis dari hasil ekstraksi — selalu butuh konfirmasi pengguna.
- Dokumen disajikan lewat `/api/receipts/[id]/file` yang memverifikasi kepemilikan; tidak pernah URL publik.
- Duplikat (hash identik, atau merchant+tanggal+nominal sama, atau nominal sama dengan transaksi tersimpan) hanya
  memunculkan peringatan, tidak menghapus apa pun.

## 7. Asisten AI

1. Pertanyaan → klasifikasi intent (10 intent utama + fallback) →
2. **SQL menghitung fakta** (agregat bulan, kategori, rata-rata harian, tagihan, anggaran, target, utang, skor) →
3. Jawaban deterministik disusun dari angka tersebut (selalu tersedia) →
4. Bila kunci AI ada, model hanya **menarasikan** fakta; setiap nominal hasil narasi diverifikasi terhadap daftar angka sah — jika ada angka tak dikenal, narasi ditolak dan jawaban deterministik yang dipakai.
5. Jawaban dikirim sebagai stream SSE dan disimpan sebagai riwayat percakapan.

---

## 8. Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan |
| `npm run build` / `npm start` | Build & server produksi |
| `npm run typecheck` | TypeScript strict |
| `npm run lint` | ESLint |
| `npm test` | Vitest (unit + integrasi DB) |
| `npm run verify` | typecheck + lint + test + build |
| `npm run db:generate` / `db:migrate` / `db:studio` | Drizzle Kit |
| `npm run db:local` | PostgreSQL tertanam untuk dev/CI |
| `npm run seed:demo -- <baseUrl> <email> <password>` | Data demo |
| `npm run smoke -- <baseUrl>` | Uji end-to-end lewat HTTP |

---

## 9. Keterbatasan yang diketahui

- **Akurasi OCR lokal**: sangat baik untuk struk cetak yang jelas, tangkapan layar transfer, dan PDF digital;
  menurun pada struk kusut, foto miring/blur, atau thermal paper pudar. Karena itu hasil selalu ditampilkan untuk
  ditinjau, dan nilai yang lemah ditandai `uncertain_fields`. Isi `OPENAI_API_KEY` bila ingin kualitas vision terbaik.
- **Model OCR lokal** diunduh sekali (~10–20 MB) ke `OCR_CACHE_DIR`. Pada serverless (Vercel) cache tidak bertahan
  antar-instance, sehingga permintaan pertama setelah cold start lebih lambat (1–3 detik). Jalankan sebagai
  container/NVMe persisten bila ingin latensi stabil.
- **Narasi asisten** memerlukan `OPENAI_API_KEY`; tanpa kunci asisten tetap menjawab dengan angka dari SQL.
- **Email reset password** memerlukan `RESEND_API_KEY`; tanpa itu tautan tersimpan di `outbox_emails`.
- **Vercel Blob**: bila `BLOB_READ_WRITE_TOKEN` kosong, bukti disimpan di disk lokal — tidak persisten pada Vercel (serverless). Produksi wajib mengisi token.
- **HEIC**: dideteksi & disimpan, tetapi mesin lokal mungkin belum bisa mendekode; ubah ke JPG bila gagal.
- **PDF terenkripsi**: gagal diekstrak; pesan error ditampilkan di panel tinjauan.
- **Rate limit** aplikasi berjalan per instance (in-memory) di luar rate limit Better Auth.
- **Restore backup** mengganti seluruh data keuangan akun (bukan merge) dan tidak memulihkan berkas gambar bukti.
- **Belum ada**: multi-akun/keluarga, sinkronisasi bank otomatis, cron Vercel terjadwal untuk tagihan (saat ini dijalankan idempoten setiap aplikasi dibuka).

## Hak Cipta & Lisensi

Copyright (c) 2026 **Mirza Razaq**. Seluruh hak cipta dilindungi — *All rights reserved*.

FINORA AI adalah perangkat lunak **proprietary**. Repositori ini dipublikasikan untuk
keperluan arsip, pencatatan waktu kepemilikan, dan referensi. Publikasi di GitHub
**bukan** pemberian lisensi: tanpa izin tertulis, dilarang menggunakan (termasuk untuk
keperluan komersial), menyalin, mengubah, atau menyebarluaskan kode ini. Ketentuan
lengkap ada di berkas [LICENSE](./LICENSE).

Kemampuan teknis GitHub untuk melihat atau mem-fork repositori publik tidak memberikan
hak apa pun atas perangkat lunak ini. Pustaka pihak ketiga (Next.js, React, Drizzle ORM,
Better Auth, Tesseract.js, pdf.js, Sharp, Recharts, Tailwind CSS) tetap tunduk pada
lisensinya masing-masing (umumnya MIT/Apache-2.0).

Untuk permintaan izin atau lisensi komersial: https://github.com/mirzasecond

## 10. Dokumentasi lanjutan

- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — langkah Neon + Vercel + Blob.
- [`docs/TESTING.md`](docs/TESTING.md) — cakupan uji dan hasil eksekusi terakhir.
