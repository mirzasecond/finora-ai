import { describe, expect, it } from "vitest";

import { looksLikeReceipt, normaliseOcrText, parseAmountToken, parseReceiptText } from "@/lib/ai/receipt-parser";

const INDOMARET = `INDOMARET
Jl. Ahmad Yani No. 45, Jakarta
Telp: 021-5551234

18/12/2026 14:32
KASIR 03

INDOMILK 1L 18.500
ROTI TAWAR 15.000
TELUR 1KG 32.000
AIR MINERAL 1.5L 5.500
--------------------------
SUBTOTAL 71.000
DISKON 3.000
PPN 11% 7.480
--------------------------
TOTAL 75.480
TUNAI 80.000
KEMBALI 4.520

TERIMA KASIH`;

const BCA_TRANSFER = `m-BCA
TRANSFER BERHASIL
Tanggal 18 Des 2026 14:32:05
Ke ANDI PRATAMA
Bank Tujuan BCA
Nominal Rp1.500.000
Biaya admin Rp0
Total Rp1.500.000
No. Ref 20261218123456
Simpan bukti ini sebagai tanda transaksi yang sah`;

const QRIS_DANA = `PEMBAYARAN QRIS BERHASIL
Merchant: Kopi Kenangan
Nominal Rp38.000
Sumber Dana DANA
Waktu 18/12/2026 09:10
Ref QRIS-889977
Terima kasih sudah membayar`;

const INVOICE = `INVOICE
PT MAJU BERSAMA
No. Invoice INV/2026/0912
Tanggal 05 Desember 2026
Jasa konsultasi desain 1.000.000
SUBTOTAL 1.000.000
PPN 11% 110.000
TOTAL TAGIHAN 1.110.000
Transfer Bank Mandiri
No. Ref INV20260912`;

describe("parseAmountToken", () => {
  it("handles Indonesian receipt formats", () => {
    expect(parseAmountToken("18.500")).toBe(18_500);
    expect(parseAmountToken("Rp 75.480")).toBe(75_480);
    expect(parseAmountToken("1,500,000")).toBe(1_500_000);
    expect(parseAmountToken("Rp1.500.000,00")).toBe(1_500_000);
    expect(parseAmountToken("75.480,-")).toBe(75_480);
    expect(parseAmountToken("")).toBeNull();
    expect(parseAmountToken("0")).toBeNull();
  });
});

describe("parseReceiptText — struk minimarket", () => {
  const { extraction, rawText } = parseReceiptText(INDOMARET, 94);

  it("extracts totals, tax and discount", () => {
    expect(extraction.total_amount).toBe(75_480);
    expect(extraction.subtotal).toBe(71_000);
    expect(extraction.tax).toBe(7_480);
    expect(extraction.discount).toBe(3_000);
  });

  it("extracts merchant, date, time and payment method", () => {
    expect(extraction.merchant_name).toMatch(/INDOMARET/i);
    expect(extraction.transaction_date).toBe("2026-12-18");
    expect(extraction.transaction_time).toBe("14:32");
    expect(extraction.payment_method).toBe("Tunai");
  });

  it("extracts line items without inventing any", () => {
    expect(extraction.items.length).toBeGreaterThanOrEqual(4);
    const milk = extraction.items.find((item) => /INDOMILK/i.test(item.description ?? ""));
    expect(milk?.total).toBe(18_500);
    expect(extraction.items.some((item) => /TOTAL/i.test(item.description ?? ""))).toBe(false);
  });

  it("keeps digits inside item names and reads quantities", () => {
    const sample = parseReceiptText(
      `INDOMARET\n18/12/2026 14:32\nINDOMILK 1L 18.500\nAIR MINERAL 1.5L 5.500\n2 X ROTI TAWAR 15.000\nTOTAL 39.000`,
      94,
    ).extraction;
    expect(sample.items.map((item) => item.description)).toEqual(["INDOMILK 1L", "AIR MINERAL 1.5L", "ROTI TAWAR"]);
    const bread = sample.items.find((item) => item.description === "ROTI TAWAR");
    expect(bread?.quantity).toBe(2);
    expect(bread?.unit_price).toBe(7_500);
  });

  it("reports high confidence and no uncertain total", () => {
    expect(extraction.confidence.total_amount).toBeGreaterThan(0.7);
    expect(extraction.uncertain_fields).not.toContain("total_amount");
    expect(extraction.currency).toBe("IDR");
    expect(rawText).toContain("INDOMARET");
  });
});

describe("parseReceiptText — bukti transfer bank", () => {
  const { extraction } = parseReceiptText(BCA_TRANSFER, 92);

  it("reads the transfer amount and reference", () => {
    expect(extraction.total_amount).toBe(1_500_000);
    expect(extraction.transaction_reference).toBe("20261218123456");
    expect(extraction.payment_method).toBe("Transfer Bank");
  });

  it("reads the recipient, date and time", () => {
    expect(extraction.merchant_name).toBe("ANDI PRATAMA");
    expect(extraction.transaction_date).toBe("2026-12-18");
    expect(extraction.transaction_time).toBe("14:32");
  });

  it("classifies outgoing transfers as expenses", () => {
    expect(extraction.transaction_type).toBe("expense");
  });
});

describe("parseReceiptText — QRIS e-wallet", () => {
  const { extraction } = parseReceiptText(QRIS_DANA, 90);

  it("reads QRIS amount, merchant and category", () => {
    expect(extraction.total_amount).toBe(38_000);
    expect(extraction.merchant_name).toMatch(/KOPI KENANGAN/i);
    expect(extraction.payment_method).toBe("QRIS");
    expect(extraction.category).toBe("Makanan & Minuman");
    expect(extraction.transaction_date).toBe("2026-12-18");
    expect(extraction.transaction_reference).toBe("QRIS-889977");
  });
});

describe("parseReceiptText — invoice dengan PPN", () => {
  const { extraction } = parseReceiptText(INVOICE, 96);

  it("reconciles subtotal + tax into the printed total", () => {
    expect(extraction.subtotal).toBe(1_000_000);
    expect(extraction.tax).toBe(110_000);
    expect(extraction.total_amount).toBe(1_110_000);
    expect(extraction.confidence.total_amount).toBeGreaterThan(0.9);
  });

  it("reads an Indonesian long-form date", () => {
    expect(extraction.transaction_date).toBe("2026-12-05");
  });
});

describe("parseReceiptText — kejujuran data", () => {
  it("returns nulls for content that is not a receipt", () => {
    const { extraction } = parseReceiptText("catatan rapat tim\nbesok jam 10", 88);
    expect(extraction.total_amount).toBeNull();
    expect(extraction.transaction_date).toBeNull();
    expect(extraction.merchant_name).toBeNull();
    expect(extraction.uncertain_fields).toEqual(expect.arrayContaining(["total_amount", "transaction_date", "merchant_name"]));
    expect(looksLikeReceipt("catatan rapat tim\nbesok jam 10")).toBe(false);
  });

  it("does not treat 'kembali' or 'tunai' as the total", () => {
    const { extraction } = parseReceiptText("TOTAL 50.000\nTUNAI 100.000\nKEMBALI 50.000", 93);
    expect(extraction.total_amount).toBe(50_000);
  });

  it("normalises noisy OCR text", () => {
    expect(normaliseOcrText("  TOTAL   75.480 \n\n  TUNAI 80.000  ")).toBe("TOTAL 75.480\nTUNAI 80.000");
  });
});
