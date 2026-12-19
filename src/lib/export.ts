import "server-only";

import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { formatIDR } from "@/lib/money";
import { formatDateID } from "@/lib/time";
import type { TransactionRow } from "@/lib/services/transactions";
import type { ReportData } from "@/lib/services/analytics";

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function transactionsToCsv(rows: TransactionRow[]): string {
  const header = ["Tanggal", "Jenis", "Nominal", "Kategori", "Merchant", "Dompet", "Dompet Tujuan", "Metode", "Referensi", "Deskripsi"];
  const lines = [header.join(",")];
  for (const row of rows) {
    lines.push(
      [
        formatDateID(row.occurredAt, "yyyy-MM-dd"),
        row.type,
        row.amount,
        row.category?.name ?? "",
        row.merchant ?? "",
        row.wallet?.name ?? "",
        row.transferWallet?.name ?? "",
        row.paymentMethod ?? "",
        row.reference ?? "",
        row.description ?? "",
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `\uFEFF${lines.join("\n")}`;
}

export async function transactionsToXlsx(rows: TransactionRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "FINORA AI";
  const sheet = workbook.addWorksheet("Transaksi");
  sheet.columns = [
    { header: "Tanggal", key: "date", width: 14 },
    { header: "Jenis", key: "type", width: 10 },
    { header: "Nominal", key: "amount", width: 16 },
    { header: "Kategori", key: "category", width: 22 },
    { header: "Merchant", key: "merchant", width: 24 },
    { header: "Dompet", key: "wallet", width: 18 },
    { header: "Dompet Tujuan", key: "transferWallet", width: 18 },
    { header: "Metode", key: "method", width: 16 },
    { header: "Referensi", key: "reference", width: 20 },
    { header: "Deskripsi", key: "description", width: 32 },
  ];
  for (const row of rows) {
    sheet.addRow({
      date: formatDateID(row.occurredAt, "yyyy-MM-dd"),
      type: row.type === "income" ? "Pemasukan" : row.type === "expense" ? "Pengeluaran" : "Transfer",
      amount: Number(row.amount),
      category: row.category?.name ?? "",
      merchant: row.merchant ?? "",
      wallet: row.wallet?.name ?? "",
      transferWallet: row.transferWallet?.name ?? "",
      method: row.paymentMethod ?? "",
      reference: row.reference ?? "",
      description: row.description ?? "",
    });
  }
  sheet.getRow(1).font = { bold: true };
  sheet.getColumn("amount").numFmt = '"Rp"#,##0.00';
  sheet.views = [{ state: "frozen", ySplit: 1 }];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function reportToPdf(report: ReportData, userName: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const accent = rgb(0.06, 0.73, 0.51);
  const ink = rgb(0.07, 0.1, 0.16);
  const muted = rgb(0.42, 0.48, 0.56);

  let y = 800;
  const marginX = 48;
  const write = (text: string, options: { size?: number; color?: typeof ink; bold?: boolean; gap?: number } = {}) => {
    page.drawText(text, {
      x: marginX,
      y,
      size: options.size ?? 10,
      font: options.bold ? bold : font,
      color: options.color ?? ink,
    });
    y -= options.gap ?? 16;
  };

  page.drawRectangle({ x: 0, y: 812, width: 595.28, height: 30, color: rgb(0.02, 0.05, 0.09) });
  page.drawText("FINORA AI", { x: marginX, y: 821, size: 12, font: bold, color: rgb(1, 1, 1) });
  page.drawText("Laporan Keuangan Bulanan", { x: 380, y: 822, size: 8, font, color: rgb(0.75, 0.85, 0.82) });

  y = 760;
  write("LAPORAN KEUANGAN", { size: 18, bold: true, gap: 24 });
  write(report.range.label, { size: 12, color: muted, gap: 28 });
  write(`Pemilik akun: ${userName}`, { size: 9, color: muted, gap: 12 });
  write(`Dibuat: ${formatDateID(new Date(), "dd MMMM yyyy HH:mm")}`, { size: 9, color: muted, gap: 24 });

  write("Ringkasan", { size: 12, bold: true, gap: 18 });
  const lines: Array<[string, string]> = [
    ["Total pemasukan", formatIDR(report.summary.income)],
    ["Total pengeluaran", formatIDR(report.summary.expense)],
    ["Arus kas bersih", formatIDR(report.summary.net)],
    ["Rasio tabungan", `${report.savingsRate}%`],
    ["Rata-rata pengeluaran harian", formatIDR(report.averageDailyExpense)],
    ["Transaksi tercatat", `${report.summary.transactionCount}`],
  ];
  for (const [label, value] of lines) {
    page.drawText(label, { x: marginX, y, size: 10, font, color: muted });
    page.drawText(value, { x: 360, y, size: 10, font: bold, color: ink });
    y -= 18;
  }

  y -= 12;
  write("Pengeluaran per kategori", { size: 12, bold: true, gap: 18 });
  if (!report.categories.length) {
    write("Belum ada pengeluaran tercatat pada periode ini.", { size: 9, color: muted });
  } else {
    for (const category of report.categories.slice(0, 12)) {
      page.drawText(category.name.slice(0, 42), { x: marginX, y, size: 9, font, color: ink });
      page.drawText(`${category.share}%`, { x: 330, y, size: 9, font, color: muted });
      page.drawText(formatIDR(category.total), { x: 420, y, size: 9, font: bold, color: ink });
      y -= 16;
    }
  }

  y -= 12;
  write("Perbandingan bulan sebelumnya", { size: 12, bold: true, gap: 18 });
  write(`Pengeluaran ${report.range.prevKey}: ${formatIDR(report.previous.expense)}`, { size: 9, color: muted });
  write(`Pemasukan ${report.range.prevKey}: ${formatIDR(report.previous.income)}`, { size: 9, color: muted });

  page.drawRectangle({ x: marginX, y: 92, width: 4, height: 26, color: accent });
  page.drawText("Semua angka dihitung dari transaksi yang dikonfirmasi pengguna.", {
    x: marginX + 12,
    y: 100,
    size: 8,
    font,
    color: muted,
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
