import "server-only";

import { and, desc, eq, ne, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { activeReceiptEngine, LOCAL_ENGINE_MODEL, type ReceiptEngineName } from "@/lib/ai/engine";
import { extractReceipt } from "@/lib/ai/openai";
import { extractDocumentText } from "@/lib/ai/local-ocr";
import { looksLikeReceipt, parseReceiptText } from "@/lib/ai/receipt-parser";
import { badRequest, notFound } from "@/lib/errors";
import { listCategories } from "@/lib/services/categories";
import {
  ALLOWED_MIME,
  deleteReceiptObject,
  hashBuffer,
  readReceipt,
  storeReceipt,
  validateUpload,
  type AllowedMime,
} from "@/lib/services/storage";
import { aiExtractionSchema, type AiExtraction } from "@/lib/validation";

export type DuplicateCandidate = {
  id: string;
  source: "receipt" | "transaction";
  merchant: string | null;
  amount: number | null;
  date: string | null;
  reason: string;
};

export type ReceiptView = {
  id: string;
  status: (typeof schema.receipts.$inferSelect)["status"];
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  extraction: AiExtraction | null;
  confidence: Record<string, number> | null;
  uncertainFields: string[] | null;
  errorMessage: string | null;
  duplicateOf: string | null;
  duplicates: DuplicateCandidate[];
  /** Mesin yang dipakai untuk dokumen ini. */
  engine: ReceiptEngineName;
  /** True bila ada mesin ekstraksi aktif (OpenAI atau lokal). */
  aiConfigured: boolean;
  transactionId: string | null;
};

export async function uploadReceipt(
  userId: string,
  file: { buffer: Buffer; fileName: string; mimeType: string },
): Promise<ReceiptView> {
  const mime = validateUpload(file.buffer, file.mimeType);
  const sha256 = hashBuffer(file.buffer);
  const stored = await storeReceipt(userId, file.buffer, mime as AllowedMime);

  const [hashDuplicate] = await db
    .select({ id: schema.receipts.id })
    .from(schema.receipts)
    .where(and(eq(schema.receipts.userId, userId), eq(schema.receipts.sha256, sha256)))
    .limit(1);

  const [receipt] = await db
    .insert(schema.receipts)
    .values({
      userId,
      fileKey: stored.key,
      fileName: file.fileName.slice(0, 180),
      mimeType: mime,
      sizeBytes: stored.size,
      sha256,
      storageProvider: stored.provider,
      duplicateOf: hashDuplicate?.id ?? null,
      status: "pending_review",
    })
    .returning();

  if (activeReceiptEngine() === "none") {
    await db
      .update(schema.receipts)
      .set({
        errorMessage:
          "EXTRACTION_DISABLED: ekstraksi otomatis dimatikan (RECEIPT_ENGINE=off). Isi data transaksi secara manual.",
        updatedAt: new Date(),
      })
      .where(eq(schema.receipts.id, receipt.id));
    return getReceipt(userId, receipt.id);
  }

  return extractAndUpdate(userId, receipt.id);
}

export async function extractAndUpdate(userId: string, receiptId: string): Promise<ReceiptView> {
  const [receipt] = await db
    .select()
    .from(schema.receipts)
    .where(and(eq(schema.receipts.id, receiptId), eq(schema.receipts.userId, userId)))
    .limit(1);
  if (!receipt) throw notFound("Dokumen tidak ditemukan.");

  try {
    const buffer = await readReceipt(receipt.fileKey, receipt.storageProvider);
    const engine = activeReceiptEngine();

    if (engine === "openai") {
      const categories = await listCategories(userId);
      const { extraction, model } = await extractReceipt({
        buffer,
        mimeType: receipt.mimeType,
        fileName: receipt.fileName,
        categoryNames: categories.filter((c) => c.type === "expense").map((c) => c.name),
      });

      await db
        .update(schema.receipts)
        .set({
          extraction: extraction as unknown as Record<string, unknown>,
          confidence: extraction.confidence,
          uncertainFields: extraction.uncertain_fields,
          aiModel: `openai:${model}`,
          status: "pending_review",
          errorMessage: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.receipts.id, receiptId));

      return getReceipt(userId, receiptId);
    }

    // Mesin lokal: OCR → parser teks struk Indonesia.
    const ocr = await extractDocumentText({ buffer, mimeType: receipt.mimeType });
    const parsed = parseReceiptText(ocr.text, ocr.confidence);
    const extraction = aiExtractionSchema.parse(parsed.extraction);

    const weak = !extraction.total_amount && !extraction.transaction_date;
    const notReceipt = !looksLikeReceipt(ocr.text);
    const note = weak
      ? `Mesin lokal membaca ${ocr.pages} halaman (keyakinan OCR ${Math.round(ocr.confidence)}%) tetapi tidak menemukan nominal/tanggal yang meyakinkan. Periksa gambar dan isi manual bila perlu.`
      : notReceipt
        ? "Teks terbaca, tetapi dokumen tidak tampak seperti struk/bukti transaksi. Mohon periksa hasilnya."
        : null;

    await db
      .update(schema.receipts)
      .set({
        extraction: extraction as unknown as Record<string, unknown>,
        confidence: extraction.confidence,
        uncertainFields: extraction.uncertain_fields,
        aiModel: LOCAL_ENGINE_MODEL,
        status: "pending_review",
        errorMessage: note,
        updatedAt: new Date(),
      })
      .where(eq(schema.receipts.id, receiptId));

    return getReceipt(userId, receiptId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Ekstraksi gagal.";
    await db
      .update(schema.receipts)
      .set({ errorMessage: message.slice(0, 500), updatedAt: new Date() })
      .where(eq(schema.receipts.id, receiptId));
    return getReceipt(userId, receiptId);
  }
}

async function findDuplicates(userId: string, receipt: typeof schema.receipts.$inferSelect): Promise<DuplicateCandidate[]> {
  const candidates: DuplicateCandidate[] = [];
  const extraction = receipt.extraction as unknown as AiExtraction | null;

  if (receipt.duplicateOf) {
    candidates.push({
      id: receipt.duplicateOf,
      source: "receipt",
      merchant: null,
      amount: null,
      date: null,
      reason: "Berkas identik (hash sama) sudah pernah diunggah.",
    });
  }

  const others = await db
    .select({
      id: schema.receipts.id,
      extraction: schema.receipts.extraction,
      createdAt: schema.receipts.createdAt,
    })
    .from(schema.receipts)
    .where(and(eq(schema.receipts.userId, userId), ne(schema.receipts.id, receipt.id)))
    .orderBy(desc(schema.receipts.createdAt))
    .limit(50);

  for (const other of others) {
    const otherExtraction = other.extraction as unknown as AiExtraction | null;
    if (!extraction || !otherExtraction) continue;
    if (
      extraction.total_amount &&
      otherExtraction.total_amount === extraction.total_amount &&
      extraction.transaction_date &&
      otherExtraction.transaction_date === extraction.transaction_date &&
      (extraction.merchant_name ?? "") === (otherExtraction.merchant_name ?? "")
    ) {
      candidates.push({
        id: other.id,
        source: "receipt",
        merchant: otherExtraction.merchant_name,
        amount: otherExtraction.total_amount,
        date: otherExtraction.transaction_date,
        reason: "Merchant, tanggal, dan nominal sama dengan dokumen lain.",
      });
    }
  }

  if (extraction?.total_amount) {
    const anchor = extraction.transaction_date
      ? new Date(`${extraction.transaction_date}T12:00:00+07:00`)
      : new Date();
    const windowStart = new Date(anchor.getTime() - 3 * 86_400_000);
    const windowEnd = new Date(anchor.getTime() + 3 * 86_400_000);
    const extractedAmount = extraction.total_amount.toFixed(2);
    const result = await db.execute(sql`
      select t.id, t.merchant, t.amount::text as amount, t.occurred_at::text as occurred_at
      from transactions t
      where t.user_id = ${userId}::uuid
        and t.type = 'expense'
        and t.amount = ${extractedAmount}
        and t.occurred_at between ${windowStart} and ${windowEnd}
      order by t.occurred_at desc limit 5
    `);
    for (const row of result.rows as unknown as Array<Record<string, unknown>>) {
      candidates.push({
        id: row.id as string,
        source: "transaction",
        merchant: (row.merchant as string) ?? null,
        amount: Number(row.amount),
        date: String(row.occurred_at).slice(0, 10),
        reason: "Nominal sama dengan transaksi yang sudah tercatat.",
      });
    }
  }

  return candidates.slice(0, 5);
}

export async function getReceipt(userId: string, id: string): Promise<ReceiptView> {
  const [receipt] = await db
    .select()
    .from(schema.receipts)
    .where(and(eq(schema.receipts.id, id), eq(schema.receipts.userId, userId)))
    .limit(1);
  if (!receipt) throw notFound("Dokumen tidak ditemukan.");

  const [linked] = await db
    .select({ id: schema.transactions.id })
    .from(schema.transactions)
    .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.receiptId, id)))
    .limit(1);

  return {
    id: receipt.id,
    status: receipt.status,
    fileName: receipt.fileName,
    mimeType: receipt.mimeType,
    sizeBytes: receipt.sizeBytes,
    createdAt: receipt.createdAt,
    extraction: (receipt.extraction as unknown as AiExtraction) ?? null,
    confidence: receipt.confidence ?? null,
    uncertainFields: receipt.uncertainFields ?? null,
    errorMessage: receipt.errorMessage,
    duplicateOf: receipt.duplicateOf,
    duplicates: await findDuplicates(userId, receipt),
    engine: activeReceiptEngine(),
    aiConfigured: activeReceiptEngine() !== "none",
    transactionId: linked?.id ?? null,
  };
}

export async function listPendingReceipts(userId: string): Promise<ReceiptView[]> {
  const rows = await db
    .select({ id: schema.receipts.id })
    .from(schema.receipts)
    .where(and(eq(schema.receipts.userId, userId), eq(schema.receipts.status, "pending_review")))
    .orderBy(desc(schema.receipts.createdAt))
    .limit(12);
  return Promise.all(rows.map((row) => getReceipt(userId, row.id)));
}

export async function discardReceipt(userId: string, id: string) {
  const [receipt] = await db
    .select()
    .from(schema.receipts)
    .where(and(eq(schema.receipts.id, id), eq(schema.receipts.userId, userId)))
    .limit(1);
  if (!receipt) throw notFound("Dokumen tidak ditemukan.");

  const [linked] = await db
    .select({ id: schema.transactions.id })
    .from(schema.transactions)
    .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.receiptId, id)))
    .limit(1);
  if (linked) throw badRequest("Dokumen sudah terhubung ke transaksi dan tidak dapat dibuang.");

  await db
    .update(schema.receipts)
    .set({ status: "discarded", updatedAt: new Date() })
    .where(eq(schema.receipts.id, id));
}

export async function readReceiptFile(userId: string, id: string) {
  const [receipt] = await db
    .select()
    .from(schema.receipts)
    .where(and(eq(schema.receipts.id, id), eq(schema.receipts.userId, userId)))
    .limit(1);
  if (!receipt) throw notFound("Dokumen tidak ditemukan.");

  const buffer = await readReceipt(receipt.fileKey, receipt.storageProvider);
  return { buffer, mimeType: receipt.mimeType, fileName: receipt.fileName };
}

export async function deleteReceipt(userId: string, id: string) {
  const [receipt] = await db
    .select()
    .from(schema.receipts)
    .where(and(eq(schema.receipts.id, id), eq(schema.receipts.userId, userId)))
    .limit(1);
  if (!receipt) throw notFound("Dokumen tidak ditemukan.");

  await db.delete(schema.receipts).where(eq(schema.receipts.id, id));
  await deleteReceiptObject(receipt.fileKey, receipt.storageProvider);
}

export { ALLOWED_MIME };
