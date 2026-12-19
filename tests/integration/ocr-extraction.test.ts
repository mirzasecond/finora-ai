/**
 * Uji pipeline OCR lokal end-to-end: gambar/PDF nyata → teks → data transaksi.
 *
 * Tidak memakai jaringan kecuali unduhan pertama model bahasa Tesseract
 * (di-cache di .storage/tessdata).
 */
import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { extractDocumentText } from "@/lib/ai/local-ocr";
import { parseReceiptText } from "@/lib/ai/receipt-parser";

const RECEIPT_LINES: Array<[string, number, string]> = [
  ["INDOMARET", 34, "bold"],
  ["Jl. Ahmad Yani No. 45, Jakarta", 20, "normal"],
  ["Telp: 021-5551234", 20, "normal"],
  ["", 16, "normal"],
  ["18/12/2026 14:32", 22, "normal"],
  ["KASIR 03", 20, "normal"],
  ["", 16, "normal"],
  ["INDOMILK 1L 18.500", 22, "normal"],
  ["ROTI TAWAR 15.000", 22, "normal"],
  ["TELUR 1KG 32.000", 22, "normal"],
  ["AIR MINERAL 1.5L 5.500", 22, "normal"],
  ["--------------------------", 22, "normal"],
  ["SUBTOTAL 71.000", 22, "normal"],
  ["DISKON 3.000", 22, "normal"],
  ["PPN 11% 7.480", 22, "normal"],
  ["--------------------------", 22, "normal"],
  ["TOTAL 75.480", 28, "bold"],
  ["TUNAI 80.000", 22, "normal"],
  ["KEMBALI 4.520", 22, "normal"],
  ["", 16, "normal"],
  ["TERIMA KASIH", 22, "normal"],
];

async function renderReceiptPng(): Promise<Buffer> {
  let y = 60;
  const text = RECEIPT_LINES.map(([line, size, weight]) => {
    const escaped = line.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const element = `<text x="60" y="${y}" font-family="DejaVu Sans Mono, monospace" font-size="${size}" font-weight="${weight}" fill="#111">${escaped}</text>`;
    y += size + 18;
    return element;
  }).join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="${y + 60}"><rect width="100%" height="100%" fill="#fdfdfb"/>${text}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

describe("mesin lokal — gambar struk", () => {
  it(
    "membaca nominal, merchant, tanggal, dan metode pembayaran dari piksel",
    async () => {
      const png = await renderReceiptPng();
      const ocr = await extractDocumentText({ buffer: png, mimeType: "image/png" });

      expect(ocr.engine).toMatch(/local-ocr/);
      expect(ocr.confidence).toBeGreaterThan(70);
      expect(ocr.text).toMatch(/INDOMARET/i);

      const { extraction } = parseReceiptText(ocr.text, ocr.confidence);
      expect(extraction.total_amount).toBe(75_480);
      expect(extraction.subtotal).toBe(71_000);
      expect(extraction.tax).toBe(7_480);
      expect(extraction.discount).toBe(3_000);
      expect(extraction.merchant_name).toMatch(/INDOMARET/i);
      expect(extraction.transaction_date).toBe("2026-12-18");
      expect(extraction.transaction_time).toBe("14:32");
      expect(extraction.payment_method).toBe("Tunai");
      expect(extraction.items.length).toBeGreaterThanOrEqual(4);
      expect(extraction.currency).toBe("IDR");
    },
    120_000,
  );

  it(
    "tidak mengarang angka pada gambar yang bukan struk",
    async () => {
      const blank = await sharp({
        create: { width: 400, height: 300, channels: 3, background: "#ffffff" },
      })
        .png()
        .toBuffer();

      const ocr = await extractDocumentText({ buffer: pngBuffer(blank), mimeType: "image/png" });
      const { extraction } = parseReceiptText(ocr.text, ocr.confidence);
      expect(extraction.total_amount).toBeNull();
      expect(extraction.transaction_date).toBeNull();
    },
    120_000,
  );
});

describe("mesin lokal — PDF", () => {
  it(
    "membaca lapisan teks PDF tanpa OCR gambar",
    async () => {
      const doc = await PDFDocument.create();
      const page = doc.addPage([420, 560]);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const lines: Array<[string, number, boolean]> = [
        ["TOKO ELEKTRONIK Sinar Jaya", 14, true],
        ["Invoice INV/2026/7781", 10, false],
        ["Tanggal 12/12/2026 10:15", 10, false],
        ["Kabel HDMI 2m        150.000", 10, false],
        ["Powerbank 10.000mAh  350.000", 10, false],
        ["SUBTOTAL             500.000", 10, false],
        ["PPN 11%               55.000", 10, false],
        ["TOTAL                555.000", 12, true],
        ["Transfer Bank BCA", 10, false],
      ];
      let y = 500;
      for (const [text, size, isBold] of lines) {
        page.drawText(text, { x: 36, y, size, font: isBold ? bold : font });
        y -= size + 14;
      }
      const pdf = Buffer.from(await doc.save());

      const extracted = await extractDocumentText({ buffer: pngBuffer(pdf), mimeType: "application/pdf" });
      expect(extracted.engine).toBe("pdf-text-layer");
      expect(extracted.text).toContain("Sinar Jaya");

      const { extraction } = parseReceiptText(extracted.text, 100);
      expect(extraction.total_amount).toBe(555_000);
      expect(extraction.tax).toBe(55_000);
      expect(extraction.transaction_date).toBe("2026-12-12");
      expect(extraction.transaction_time).toBe("10:15");
      expect(extraction.payment_method).toBe("Transfer Bank");
    },
    120_000,
  );
});

/** Buffer Node → Buffer segar (menghindari sharing memory dengan pdf.js/sharp). */
function pngBuffer(buffer: Buffer): Buffer {
  return Buffer.from(buffer);
}
