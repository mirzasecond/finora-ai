# Pengujian FINORA AI

Tiga lapis pengujian, semuanya dapat dijalankan ulang:

| Lapis | Perintah | Cakupan |
| --- | --- | --- |
| Unit (tanpa DB) | `npm test` | aritmetika uang, parsing input Indonesia, batas bulan Asia/Jakarta, klasifikasi intent AI, kontrak ekstraksi AI, ambang anggaran, **parser struk Indonesia** (minimarket, transfer bank, QRIS, invoice, kasus "bukan struk") |
| Integrasi OCR lokal | `npm test` | **gambar struk nyata → OCR → data transaksi** dan **PDF → lapisan teks → data transaksi**, termasuk uji "tidak mengarang angka" pada gambar kosong |
| Integrasi database | `npm test` (bagian 2, butuh `DATABASE_URL`) | ledger: pemasukan/pengeluaran/transfer, edit & hapus, kepemilikan antar akun, batas bulan, progres anggaran, kontribusi tabungan, anti-duplikat tagihan berulang |
| End-to-end HTTP | `npm run smoke -- <baseUrl>` | alur nyata lewat API publik: autentikasi, dompet, transaksi, transfer, dasbor, anggaran, target, unggah & konfirmasi bukti, asisten, ekspor, otorisasi lintas akun |

```bash
# 1. Siapkan database (Neon, atau PostgreSQL tertanam)
npm run db:local &
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/finora npm run db:migrate

# 2. Unit + integrasi
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55432/finora npm test

# 3. End-to-end (server produksi harus berjalan)
npm run build && npm start &
AUTH_RATE_LIMIT=off npm run smoke -- http://127.0.0.1:3000
```

## Hasil eksekusi terakhir

- `npm run typecheck` → **0 error** (TypeScript strict).
- `npm run lint` → **0 error** (2 peringatan informasional dari React Compiler terkait API React Hook Form).
- `npm test` → **61 lulus / 61** (6 berkas): unit + integrasi database + pipeline OCR lokal.
- `npm run build` → build produksi sukses (22 route API + 13 halaman aplikasi).
- `npm run smoke` → **49 lulus / 0 gagal** pada server produksi (`next start`), termasuk ekstraksi struk
  sungguhan lewat HTTP (nominal 75.480, merchant, tanggal, jam, metode bayar terbaca dari piksel gambar).

## Kasus uji kebenaran finansial yang eksplisit

1. Pengeluaran mengurangi saldo dompet. ✅
2. Pemasukan menambah saldo dompet. ✅
3. Transfer mengurangi dompet sumber. ✅
4. Transfer menambah dompet tujuan. ✅
5. Transfer tidak memengaruhi total pemasukan/pengeluaran. ✅ (nilai agregat sebelum = sesudah)
6. Edit transaksi menghitung ulang saldo. ✅
7. Hapus transaksi membalik dampaknya. ✅
8. Bukti duplikat menghasilkan peringatan (bukan penghapusan). ✅ (uji API: `duplicateOf` + daftar kandidat)
9. Laporan bulanan menghormati batas Asia/Jakarta. ✅ (23:30 WIB 31 Des vs 00:30 WIB 1 Jan)
10. Perhitungan memakai aritmetika aman desimal. ✅ (`0.1 + 0.2 === 0.30`)
11. Otorisasi kepemilikan: akun lain tidak dapat membaca/mengubah/menulis data milik akun pertama. ✅
12. Tagihan berulang tidak pernah membuat transaksi ganda untuk periode yang sama. ✅

## Yang tidak dapat diuji otomatis tanpa kredensial

- Ekstraksi AI Vision (OpenAI) dengan dokumen nyata — butuh `OPENAI_API_KEY`; kontrak schema & validasinya diuji unit.
  Pipeline lokal (yang aktif tanpa kunci) justru diuji end-to-end dengan gambar dan PDF sungguhan.
- Pengiriman email reset password (butuh `RESEND_API_KEY`); record outbox diverifikasi di database.
- Persistensi Vercel Blob (butuh `BLOB_READ_WRITE_TOKEN`); jalur penyimpanan diuji lewat penyimpanan disk lokal dengan
  validasi tipe berkas, hash, dan akses terautentikasi.
