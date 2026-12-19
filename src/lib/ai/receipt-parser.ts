/**
 * Parser struk & bukti transaksi Indonesia — berjalan sepenuhnya lokal.
 *
 * Input: teks hasil OCR (atau lapisan teks PDF). Output: kontrak yang sama
 * dengan hasil AI Vision (`AiExtraction`), sehingga seluruh alur validasi,
 * deteksi duplikat, dan peninjauan pengguna tetap berlaku.
 *
 * Prinsip: hanya melaporkan yang benar-benar ada di teks. Tidak ditemukan →
 * null. Setiap nilai membawa tingkat keyakinan yang dihitung dari kekuatan
 * bukti (kata kunci, konsistensi aritmetika, kualitas OCR).
 */
import type { AiExtraction } from "@/lib/validation";

export type ParsedReceipt = {
  extraction: AiExtraction;
  /** Teks mentah yang dipakai (untuk audit/peninjauan). */
  rawText: string;
  engineNote: string;
};

const MONTHS: Record<string, number> = {
  jan: 1, januari: 1,
  feb: 2, februari: 2, pebruari: 2,
  mar: 3, maret: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6,
  jul: 7, juli: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12,
};

const PAYMENT_RULES: Array<{ method: string; pattern: RegExp }> = [
  { method: "QRIS", pattern: /\bq\s*r\s*i\s*s\b|\bqr\s*code\b/i },
  { method: "Tunai", pattern: /\btunai\b|\bcash\b|\buang\s*muka\b/i },
  { method: "Kartu Debit", pattern: /\bdebit\b|\bkartu\s*debit\b|\bdebt\b/i },
  { method: "Kartu Kredit", pattern: /\bkredit\b|\bkartu\s*kredit\b|\bcredit\s*card\b/i },
  { method: "Transfer Bank", pattern: /\btransfer\b|\btrf\b|\bintra\s*bank\b|\bantar\s*bank\b/i },
  { method: "E-Wallet", pattern: /\bovo\b|\bgopay\b|\bdana\b|\bshopeepay\b|\blinkaja\b|\bjenius\b/i },
];

const CATEGORY_RULES: Array<{ category: string; pattern: RegExp }> = [
  { category: "Makanan & Minuman", pattern: /\bindomaret\b|\balfamart\b|\balfamidi\b|\bwarung\b|\brestoran\b|\brestaurant\b|\bcafe\b|\bkopi\b|\bcoffee\b|\bstarbucks\b|\bkfc\b|\bmcd\b|\bburger\b|\bpizza\b|\bbakmi\b|\bmie\b|\bnasi\b|\bsushi\b|\bchatime\b|\bboba\b|\bbakery\b|\broti\b|\bmart\b|\bsupermarket\b|\bgrocer/i },
  { category: "Transportasi", pattern: /\bgojek\b|\bgrab\b|\bmaxim\b|\bbluebird\b|\btaksi\b|\btaxi\b|\bpertamina\b|\bshell\b|\bspbu\b|\bbensin\b|\bparkir\b|\bparking\b|\bkereta\b|\bkai\b|\bcommuter\b|\bmrt\b|\blrt\b|\btransjakarta\b|\btiket\b|\bflight\b|\bpenerbangan\b|\bgaruda\b|\blion\b|\bcitilink\b|\bdamri\b/i },
  { category: "Belanja", pattern: /\btokopedia\b|\bshopee\b|\blazada\b|\bbukalapak\b|\bblibli\b|\buniqlo\b|\bh&m\b|\bzara\b|\bace\s*hardware\b|\biKEA\b|\bmall\b|\bstore\b|\bbelanja\b|\bfashion\b|\bsepatu\b|\bcelana\b|\bbaju\b/i },
  { category: "Tagihan & Utilitas", pattern: /\bpln\b|\btoken\b|\blistrik\b|\btelkom\b|\bindihome\b|\bbiznet\b|\bfirst\s*media\b|\bmyrepublic\b|\bpdam\b|\bair\b|\bgas\b|\bpgn\b|\bpulsa\b|\bkuota\b|\bdata\b|\bwifi\b|\binternet\b|\btagihan\b|\bbpjs\b/i },
  { category: "Hiburan", pattern: /\bnetflix\b|\bspotify\b|\bviu\b|\bvidio\b|\bdisney\b|\bhbo\b|\bprime\s*video\b|\byoutube\s*premium\b|\bcinema\b|\bxxi\b|\bcgv\b|\bbioskop\b|\bgame\b|\bsteam\b|\bplaystation\b|\bconcert\b|\bkonser\b/i },
  { category: "Kesehatan", pattern: /\bapotek\b|\bapotik\b|\bk24\b|\bguardian\b|\bwatsons\b|\bklinik\b|\brumah\s*sakit\b|\bhospital\b|\bdokter\b|\bobat\b|\bvitamin\b|\blab\b|\bmedical\b/i },
  { category: "Pendidikan", pattern: /\budemy\b|\bcoursera\b|\bsekolah\b|\bkuliah\b|\bkampus\b|\buniversitas\b|\bbuku\b|\bebook\b|\bkelas\b|\bcourse\b|\bpelatihan\b|\bspp\b/i },
  { category: "Rumah", pattern: /\bperbaikan\b|\brenovasi\b|\bfurnitur\b|\bperabot\b|\bcat\b|\bkeran\b|\bservis\b|\bperawatan\b|\bhome\b/i },
  { category: "Donasi", pattern: /\bdonasi\b|\bsedekah\b|\bzakat\b|\binfaq\b|\byayasan\b|\bdonation\b|\bcharity\b/i },
];

const TOTAL_KEYWORDS =
  /\b(grand\s*total|total\s*(bayar|akhir|transaksi|transfer|nominal|amount|tagihan|belanja)|total\s*harga|jumlah\s*(bayar|total|transaksi|transfer|tagihan)|nominal|amount|total)\b/i;
const SUBTOTAL_KEYWORDS = /\b(sub\s*total|subtotal|dpp|total\s*harga\s*sebelum)\b/i;
const TAX_KEYWORDS = /\b(ppn|pb1|pajak|tax|vat|service\s*charge|biaya\s*layanan|biaya\s*admin|admin\s*fee)\b/i;
const DISCOUNT_KEYWORDS = /\b(diskon|discount|potongan|voucher|promo|hemat|cashback)\b/i;
const CASH_KEYWORDS = /\b(tunai|cash|dibayar|bayar|kembalian|kembali|change)\b/i;
const NON_TOTAL_KEYWORDS =
  /\b(sub\s*total|subtotal|tunai|cash|kembali|kembalian|change|diskon|discount|potongan|ppn|pb1|pajak|tax|hemat|item|qty|jumlah\s*item|poin|point|saldo|limit)\b/i;

/** Normalisasi teks OCR: spasi, karakter pengganti, dan pembacaan angka. */
export function normaliseOcrText(text: string): string {
  return text
    .replace(/\r/g, "\n")
    .replace(/[“”„]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[|]/g, " ")
    .replace(/[ \t\u00a0]+/g, " ")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

/** Memperbaiki salah baca OCR yang khas pada token angka (O→0, l/I→1, S→5). */
function repairDigits(token: string): string {
  return token
    .replace(/[OoQ]/g, "0")
    .replace(/[lI]/g, "1")
    .replace(/[Ss]/g, "5")
    .replace(/[Bb]/g, "8");
}

/** Mengubah token nominal Indonesia menjadi angka. */
export function parseAmountToken(raw: string): number | null {
  if (!raw) return null;
  let token = raw.replace(/rp\.?/gi, "").replace(/\s/g, "").replace(/(,-|\.-)$/g, "").replace(/[^0-9.,\-]/g, "");
  if (!token) return null;
  const negative = token.startsWith("-");
  token = token.replace(/-/g, "");

  const hasComma = token.includes(",");
  const hasDot = token.includes(".");

  if (hasComma && hasDot) {
    token = token.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    const decimals = token.split(",").pop() ?? "";
    token = decimals.length <= 2 ? token.replace(",", ".") : token.replace(/,/g, "");
  } else if (hasDot) {
    const parts = token.split(".");
    const thousands = parts.length > 1 && parts.slice(1).every((part) => part.length === 3);
    // "75.480" = tujuh puluh lima ribu; "75.48" = desimal.
    token = thousands ? token.replace(/\./g, "") : token;
  }

  const value = Number(token);
  if (!Number.isFinite(value) || value === 0) return null;
  return negative ? -value : value;
}

type AmountMatch = { amount: number; raw: string; index: number; length: number };

function findAmountInLine(line: string): AmountMatch | null {
  const matches = [...line.matchAll(/(?:rp\.?\s*)?([0-9OoIlSsBb][0-9OoIlSsBb.,]{1,15})/g)];
  const candidates: Array<AmountMatch & { separated: boolean }> = [];

  for (const match of matches) {
    const raw = match[1];
    const index = match.index ?? 0;
    const after = line.slice(index + match[0].length, index + match[0].length + 2);
    // Persentase ("PPN 11%") bukan nominal uang.
    if (after.startsWith("%") || /%\s*$/.test(raw)) continue;

    const amount = parseAmountToken(raw) ?? parseAmountToken(repairDigits(raw));
    if (amount === null || Math.abs(amount) < 1) continue;
    candidates.push({
      raw,
      amount,
      index: index + (match[0].length - raw.length),
      length: raw.length,
      separated: /[.,]\d{3}/.test(raw),
    });
  }

  if (!candidates.length) return null;
  // Utamakan token dengan pemisah ribuan (nominal uang), lalu nilai terbesar.
  candidates.sort((a, b) => {
    if (a.separated !== b.separated) return a.separated ? -1 : 1;
    return Math.abs(b.amount) - Math.abs(a.amount);
  });
  return candidates[0];
}

function amountFromLine(line: string): { amount: number; raw: string } | null {
  const match = findAmountInLine(line);
  return match ? { amount: match.amount, raw: match.raw } : null;
}

function normaliseKeywords(line: string): string {
  return line
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "l")
    .replace(/5/g, "s");
}

function parseDate(text: string): { iso: string | null; confidence: number; twoDigitYear: boolean } {
  const candidates: Array<{ iso: string; confidence: number; twoDigitYear: boolean }> = [];

  for (const match of text.matchAll(/\b(\d{1,2})\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{2,4})\b/g)) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    let year = Number(match[3]);
    const twoDigitYear = match[3].length === 2;
    if (twoDigitYear) year += 2000;
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 2000 && year <= 2100) {
      candidates.push({
        iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        confidence: twoDigitYear ? 0.7 : 0.95,
        twoDigitYear,
      });
    }
  }

  for (const match of text.matchAll(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/g)) {
    const month = MONTHS[match[2].toLowerCase()];
    const day = Number(match[1]);
    const year = Number(match[3]);
    if (month && day >= 1 && day <= 31) {
      candidates.push({
        iso: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
        confidence: 0.95,
        twoDigitYear: false,
      });
    }
  }

  for (const match of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    candidates.push({ iso: `${match[1]}-${match[2]}-${match[3]}`, confidence: 0.98, twoDigitYear: false });
  }

  if (!candidates.length) return { iso: null, confidence: 0, twoDigitYear: false };
  const best = candidates[0];
  return { iso: best.iso, confidence: best.confidence, twoDigitYear: best.twoDigitYear };
}

function parseTime(text: string): { time: string | null; confidence: number } {
  const explicit = text.match(/\b(?:jam|pukul|time)\s*:?\s*(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/i);
  const generic = text.match(/\b(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\b/);
  const match = explicit ?? generic;
  if (!match) return { time: null, confidence: 0 };
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return { time: null, confidence: 0 };
  return { time: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`, confidence: explicit ? 0.95 : 0.75 };
}

function parseMerchant(lines: string[]): { merchant: string | null; confidence: number } {
  const generic =
    /(struk|receipt|bukti|invoice|faktur|transfer|nota|kwitansi|tagihan|pembayaran|transaksi|berhasil|sukses|m-banking|mobile banking|internet banking)/i;
  const labelPattern =
    /^(?:ke|kepada|penerima|nama penerima|berita|tujuan|merchant|toko|nama merchant|nama)\b\s*:?\s*(.+)$/i;

  for (const line of lines.slice(0, 12)) {
    const label = line.match(labelPattern);
    const value = label?.[1]?.trim() ?? "";
    if (value.length >= 3 && !/^\d+$/.test(value)) {
      return { merchant: value.slice(0, 80), confidence: 0.9 };
    }
  }

  for (const line of lines.slice(0, 6)) {
    const clean = line.replace(/[*#=_~]/g, " ").trim();
    const keywords = normaliseKeywords(clean);
    if (
      TOTAL_KEYWORDS.test(keywords) ||
      SUBTOTAL_KEYWORDS.test(keywords) ||
      TAX_KEYWORDS.test(keywords) ||
      DISCOUNT_KEYWORDS.test(keywords) ||
      CASH_KEYWORDS.test(keywords)
    ) {
      continue;
    }
    if (clean.length < 3 || clean.length > 60) continue;
    const letters = (clean.match(/[A-Za-z]/g) ?? []).length;
    if (letters < 3) continue;
    if (/^(jl\.?|jalan|telp|telpon|phone|npwp|alamat|kasir|no\.?\s)/i.test(clean)) continue;
    if (generic.test(clean) && clean.split(" ").length <= 3) continue;
    const upperRatio = (clean.match(/[A-Z]/g) ?? []).length / Math.max(letters, 1);
    return { merchant: clean.slice(0, 80), confidence: upperRatio > 0.6 ? 0.85 : 0.65 };
  }
  return { merchant: null, confidence: 0 };
}

function detectPaymentMethod(text: string): { method: string | null; confidence: number } {
  for (const rule of PAYMENT_RULES) {
    if (rule.pattern.test(text)) return { method: rule.method, confidence: 0.9 };
  }
  return { method: null, confidence: 0 };
}

function detectCategory(text: string): { category: string | null; confidence: number } {
  for (const rule of CATEGORY_RULES) {
    if (rule.pattern.test(text)) return { category: rule.category, confidence: 0.75 };
  }
  return { category: null, confidence: 0 };
}

function detectTransactionType(text: string): AiExtraction["transaction_type"] {
  if (/(transfer\s*masuk|dana\s*masuk|uang\s*masuk|penerimaan|menerima|incoming|received|kredit\s*masuk|saldo\s*masuk)/i.test(text)) {
    return "income";
  }
  return "expense";
}

function detectReference(text: string): { reference: string | null; confidence: number } {
  const patterns = [
    /\b(?:no\.?\s*)?(?:ref(?:erensi)?|reference)\s*(?:no\.?)?\s*[:#]?\s*([A-Z0-9][A-Z0-9._-]{3,30})/i,
    /\b(?:trx|transaction|transaksi)\s*(?:id|no\.?|nomor)?\s*[:#]?\s*([A-Z0-9][A-Z0-9._-]{3,30})/i,
    /\b(?:no\.?\s*jurnal|nomor\s*jurnal|kode\s*transaksi|id\s*transaksi)\s*[:#]?\s*([A-Z0-9][A-Z0-9._-]{3,30})/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1] && !/^(rp|total|tunai|bayar)$/i.test(match[1])) {
      return { reference: match[1].toUpperCase(), confidence: 0.85 };
    }
  }
  return { reference: null, confidence: 0 };
}

type LineValue = { line: string; amount: number; keyword: string };

/** Mengumpulkan baris yang memiliki kata kunci ringkasan beserta nominalnya. */
function collectSummaryValues(lines: string[]) {
  const totals: LineValue[] = [];
  const subtotals: LineValue[] = [];
  const taxes: LineValue[] = [];
  const discounts: LineValue[] = [];
  const cash: LineValue[] = [];

  for (const line of lines) {
    const amount = amountFromLine(line);
    if (!amount) continue;
    const keywords = normaliseKeywords(line);

    if (SUBTOTAL_KEYWORDS.test(keywords)) {
      subtotals.push({ line, amount: amount.amount, keyword: "subtotal" });
      continue;
    }
    if (NON_TOTAL_KEYWORDS.test(keywords)) {
      if (TAX_KEYWORDS.test(keywords)) taxes.push({ line, amount: amount.amount, keyword: "tax" });
      else if (DISCOUNT_KEYWORDS.test(keywords)) discounts.push({ line, amount: amount.amount, keyword: "discount" });
      else if (CASH_KEYWORDS.test(keywords)) cash.push({ line, amount: amount.amount, keyword: "cash" });
      continue;
    }
    if (TAX_KEYWORDS.test(keywords)) {
      taxes.push({ line, amount: amount.amount, keyword: "tax" });
      continue;
    }
    if (DISCOUNT_KEYWORDS.test(keywords)) {
      discounts.push({ line, amount: amount.amount, keyword: "discount" });
      continue;
    }
    if (TOTAL_KEYWORDS.test(keywords)) {
      totals.push({ line, amount: amount.amount, keyword: "total" });
    }
  }

  return { totals, subtotals, taxes, discounts, cash };
}

function parseItems(lines: string[]): AiExtraction["items"] {
  const items: AiExtraction["items"] = [];
  for (const line of lines) {
    const keywords = normaliseKeywords(line);
    if (TOTAL_KEYWORDS.test(keywords) || SUBTOTAL_KEYWORDS.test(keywords) || TAX_KEYWORDS.test(keywords)) continue;
    if (DISCOUNT_KEYWORDS.test(keywords) || CASH_KEYWORDS.test(keywords)) continue;
    if (/\b(jl\.?|jalan|telp|telpon|npwp|kasir|terima\s*kasih|thank|tanggal|jam|no\.?\s*ref)\b/i.test(line)) continue;

    const qtyMatch = line.match(/\b(\d{1,3})\s*[xX*]\s*(?:rp\.?\s*)?([0-9][0-9.,]*)/);
    const leadingQty = line.match(/^\s*(\d{1,3})\s*[xX*]\s+/);
    const amount = findAmountInLine(line);
    if (!amount) continue;

    // Hapus hanya rentang nominal (dan pola kuantitas "2 x 15.000"), bukan
    // seluruh angka: "AIR MINERAL 1.5L 5.500" → "AIR MINERAL 1.5L".
    const ranges: Array<[number, number]> = [[amount.index, amount.index + amount.length]];
    if (qtyMatch && qtyMatch.index !== undefined && qtyMatch.index < amount.index) {
      ranges.push([qtyMatch.index, qtyMatch.index + qtyMatch[0].length]);
    } else if (leadingQty && leadingQty.index !== undefined) {
      ranges.push([leadingQty.index, leadingQty.index + leadingQty[0].length]);
    }
    ranges.sort((a, b) => b[0] - a[0]);

    let description = line;
    for (const [start, end] of ranges) {
      description = `${description.slice(0, start)} ${description.slice(end)}`;
    }
    description = description
      .replace(/\brp\.?\b/gi, " ")
      .replace(/[-–—_.]{2,}/g, " ")
      .replace(/[|:;]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (description.replace(/[^A-Za-z]/g, "").length < 2) continue;
    if (/^\d+$/.test(description)) continue;

    const quantity = leadingQty ? Number(leadingQty[1]) : qtyMatch ? Number(qtyMatch[1]) : null;
    const unitPrice = qtyMatch
      ? parseAmountToken(qtyMatch[2])
      : quantity && quantity > 1 && amount.amount % quantity === 0
        ? amount.amount / quantity
        : null;

    items.push({
      description: description.slice(0, 60),
      quantity: quantity && quantity > 0 ? quantity : null,
      unit_price: unitPrice,
      total: amount.amount,
    });
    if (items.length >= 40) break;
  }
  return items;
}

function clampConfidence(value: number): number {
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

/** Inti parser: teks → data transaksi terstruktur. */
export function parseReceiptText(rawText: string, ocrConfidence = 90): ParsedReceipt {
  const text = normaliseOcrText(rawText);
  const lines = text.split("\n");
  const ocrFactor = 0.55 + 0.45 * (Math.max(0, Math.min(100, ocrConfidence)) / 100);

  const date = parseDate(text);
  const time = parseTime(text);
  const merchant = parseMerchant(lines);
  const payment = detectPaymentMethod(text);
  const categoryText = lines
    .filter((line) => {
      const keywords = normaliseKeywords(line);
      return !(
        TOTAL_KEYWORDS.test(keywords) ||
        SUBTOTAL_KEYWORDS.test(keywords) ||
        TAX_KEYWORDS.test(keywords) ||
        DISCOUNT_KEYWORDS.test(keywords) ||
        CASH_KEYWORDS.test(keywords)
      );
    })
    .join("\n");
  const category = detectCategory(categoryText || text);
  const reference = detectReference(text);
  const type = detectTransactionType(text);
  const summary = collectSummaryValues(lines);
  const items = parseItems(lines);

  const subtotalValue = summary.subtotals.length ? Math.max(...summary.subtotals.map((entry) => entry.amount)) : null;
  const taxValue = summary.taxes.length ? Math.max(...summary.taxes.map((entry) => entry.amount)) : null;
  const discountValue = summary.discounts.length ? Math.max(...summary.discounts.map((entry) => entry.amount)) : null;

  let totalValue: number | null = null;
  let totalConfidence = 0;

  if (summary.totals.length) {
    // Ambil kandidat terbesar dari baris ber-kata-kunci TOTAL; biasanya baris
    // terakhir setelah subtotal/pajak.
    const best = summary.totals.reduce((acc, entry) => (entry.amount > acc.amount ? entry : acc), summary.totals[0]);
    totalValue = best.amount;
    totalConfidence = 0.9;
  }

  // Rekonsiliasi aritmetika: subtotal + pajak − diskon.
  if (subtotalValue !== null) {
    const computed = subtotalValue + (taxValue ?? 0) - (discountValue ?? 0);
    if (totalValue === null) {
      totalValue = computed > 0 ? computed : null;
      totalConfidence = 0.75;
    } else if (Math.abs(computed - totalValue) <= Math.max(200, computed * 0.02)) {
      totalConfidence = 0.97;
    } else {
      totalConfidence = 0.6;
    }
  }

  // Cadangan: tidak ada kata kunci total, tetapi ada item → jumlahkan item.
  if (totalValue === null && items.length >= 2) {
    const itemSum = items.reduce((acc, item) => acc + (item.total ?? 0), 0);
    if (itemSum > 0) {
      totalValue = Math.round(itemSum * 100) / 100;
      totalConfidence = 0.5;
    }
  }

  // Total tidak boleh lebih kecil dari subtotal (kecuali diskon besar).
  if (totalValue !== null && subtotalValue !== null && totalValue < subtotalValue && totalValue !== computedSafe(subtotalValue, taxValue, discountValue)) {
    totalConfidence = Math.min(totalConfidence, 0.55);
  }

  const receiptLike = looksLikeReceipt(text);
  const merchantAccepted =
    merchant.merchant && (receiptLike || totalValue !== null || date.iso !== null) ? merchant : { merchant: null, confidence: 0 };

  const extraction: AiExtraction = {
    merchant_name: merchantAccepted.merchant,
    transaction_date: date.iso,
    transaction_time: time.time,
    total_amount: totalValue,
    subtotal: subtotalValue,
    tax: taxValue,
    discount: discountValue,
    payment_method: payment.method,
    transaction_reference: reference.reference,
    transaction_type: type,
    category: category.category,
    currency: "IDR",
    items,
    confidence: {},
    uncertain_fields: [],
  };

  const confidence: Record<string, number> = {
    merchant_name: clampConfidence(merchantAccepted.confidence * ocrFactor),
    transaction_date: clampConfidence(date.confidence * ocrFactor),
    transaction_time: clampConfidence(time.confidence * ocrFactor),
    total_amount: clampConfidence(totalConfidence * ocrFactor),
    subtotal: subtotalValue !== null ? clampConfidence(0.85 * ocrFactor) : 0,
    tax: taxValue !== null ? clampConfidence(0.85 * ocrFactor) : 0,
    discount: discountValue !== null ? clampConfidence(0.85 * ocrFactor) : 0,
    payment_method: clampConfidence(payment.confidence * ocrFactor),
    transaction_reference: clampConfidence(reference.confidence * ocrFactor),
    category: clampConfidence(category.confidence * ocrFactor),
  };

  const uncertain: string[] = [];
  for (const [field, score] of Object.entries(confidence)) {
    if (score > 0 && score < 0.7) uncertain.push(field);
  }
  for (const field of ["total_amount", "transaction_date", "merchant_name"]) {
    if (extraction[field as keyof AiExtraction] === null && !uncertain.includes(field)) uncertain.push(field);
  }

  extraction.confidence = Object.fromEntries(Object.entries(confidence).filter(([, value]) => value > 0));
  extraction.uncertain_fields = uncertain;

  const engineNote = [
    `OCR lokal (ind+eng), keyakinan ${Math.round(ocrConfidence)}%`,
    `${lines.length} baris teks`,
    `${items.length} item terdeteksi`,
  ].join(" · ");

  return { extraction, rawText: text, engineNote };
}

function computedSafe(subtotal: number, tax: number | null, discount: number | null): number {
  return Math.round((subtotal + (tax ?? 0) - (discount ?? 0)) * 100) / 100;
}

/** Deteksi apakah dokumen tampak seperti struk/bukti transaksi. */
export function looksLikeReceipt(text: string): boolean {
  const signals = [
    /total/i,
    /rp/i,
    /\d{1,3}[.,]\d{3}/,
    /(tunai|qris|transfer|debit|kredit)/i,
    /(struk|invoice|nota|bukti)/i,
  ];
  const score = signals.reduce((acc, pattern) => acc + (pattern.test(text) ? 1 : 0), 0);
  return score >= 2;
}
