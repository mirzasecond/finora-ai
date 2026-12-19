import "server-only";

import OpenAI from "openai";

import { aiConfig, isAiConfigured } from "@/lib/env";
import { serviceUnavailable } from "@/lib/errors";
import { aiExtractionSchema, type AiExtraction } from "@/lib/validation";

let client: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  const { apiKey } = aiConfig();
  if (!apiKey) {
    throw serviceUnavailable(
      "Fitur AI belum dikonfigurasi. Tambahkan OPENAI_API_KEY pada environment untuk mengaktifkan pemindaian struk dan asisten AI.",
      "AI_NOT_CONFIGURED",
    );
  }
  client ??= new OpenAI({ apiKey, maxRetries: 2, timeout: 90_000 });
  return client;
}

export const aiReady = isAiConfigured;

/** JSON schema for OpenAI structured output (strict mode). */
const receiptJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: [
    "merchant_name",
    "transaction_date",
    "transaction_time",
    "total_amount",
    "subtotal",
    "tax",
    "discount",
    "payment_method",
    "transaction_reference",
    "transaction_type",
    "category",
    "currency",
    "items",
    "confidence",
    "uncertain_fields",
  ],
  properties: {
    merchant_name: { type: ["string", "null"] },
    transaction_date: { type: ["string", "null"], description: "YYYY-MM-DD" },
    transaction_time: { type: ["string", "null"], description: "HH:MM 24h" },
    total_amount: { type: ["number", "null"] },
    subtotal: { type: ["number", "null"] },
    tax: { type: ["number", "null"] },
    discount: { type: ["number", "null"] },
    payment_method: { type: ["string", "null"] },
    transaction_reference: { type: ["string", "null"] },
    transaction_type: { type: "string", enum: ["income", "expense"] },
    category: { type: ["string", "null"] },
    currency: { type: "string" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["description", "quantity", "unit_price", "total"],
        properties: {
          description: { type: ["string", "null"] },
          quantity: { type: ["number", "null"] },
          unit_price: { type: ["number", "null"] },
          total: { type: ["number", "null"] },
        },
      },
    },
    confidence: {
      type: "object",
      additionalProperties: { type: "number" },
    },
    uncertain_fields: { type: "array", items: { type: "string" } },
  },
} as const;

const SYSTEM_PROMPT = `Anda adalah mesin ekstraksi data transaksi keuangan Indonesia.
Baca dokumen (struk, bukti transfer bank, QRIS, e-wallet, invoice, marketplace) dan kembalikan HANYA fakta yang terlihat.
Aturan wajib:
- Jangan mengarang nilai. Jika informasi tidak terbaca, isi null.
- total_amount adalah jumlah akhir yang dibayar/diterima (setelah pajak & diskon).
- transaction_date format YYYY-MM-DD. Jika tahun tidak terlihat, gunakan tahun berjalan HANYA jika tanggal & bulan terlihat jelas; jika tidak, null.
- transaction_time format HH:MM (24 jam).
- currency selalu "IDR" kecuali dokumen jelas menyebut mata uang lain.
- transaction_type: "income" hanya untuk dokumen yang jelas menunjukkan uang masuk (mis. bukti transfer masuk); selain itu "expense".
- category harus salah satu dari daftar kategori yang diberikan, atau null jika tidak yakin.
- confidence: nilai 0..1 untuk field penting (total_amount, transaction_date, merchant_name, category).
- uncertain_fields: daftar nama field yang meragukan.`;

export type ReceiptImageInput = {
  buffer: Buffer;
  mimeType: string;
  fileName: string;
  categoryNames: string[];
};

export async function extractReceipt(input: ReceiptImageInput): Promise<{
  extraction: AiExtraction;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number };
}> {
  const openai = getOpenAI();
  const { visionModel } = aiConfig();
  const prompt = `${SYSTEM_PROMPT}\n\nKategori yang tersedia: ${input.categoryNames.join(", ")}`;
  const base64 = input.buffer.toString("base64");

  let raw: string | null = null;
  let usage: { promptTokens?: number; completionTokens?: number } | undefined;

  if (input.mimeType === "application/pdf") {
    const response = await openai.responses.create({
      model: visionModel,
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: prompt },
            {
              type: "input_file",
              filename: input.fileName,
              file_data: `data:application/pdf;base64,${base64}`,
            },
          ],
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "receipt_extraction",
          strict: true,
          schema: receiptJsonSchema as unknown as Record<string, unknown>,
        },
      },
    });
    raw = response.output_text || null;
    usage = {
      promptTokens: response.usage?.input_tokens,
      completionTokens: response.usage?.output_tokens,
    };
  } else {
    const response = await openai.chat.completions.create({
      model: visionModel,
      messages: [
        { role: "system", content: prompt },
        {
          role: "user",
          content: [
            { type: "text", text: "Ekstrak data transaksi dari dokumen ini." },
            {
              type: "image_url",
              image_url: { url: `data:${input.mimeType};base64,${base64}`, detail: "high" },
            },
          ],
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "receipt_extraction",
          strict: true,
          schema: receiptJsonSchema as unknown as Record<string, unknown>,
        },
      },
      temperature: 0,
    });
    raw = response.choices[0]?.message?.content ?? null;
    usage = {
      promptTokens: response.usage?.prompt_tokens,
      completionTokens: response.usage?.completion_tokens,
    };
  }

  if (!raw) throw new Error("AI tidak mengembalikan hasil ekstraksi.");

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(raw);
  } catch {
    throw new Error("AI mengembalikan JSON yang tidak valid.");
  }

  const parsed = aiExtractionSchema.safeParse(parsedJson);
  if (!parsed.success) {
    throw new Error(`Hasil AI tidak sesuai skema: ${parsed.error.issues[0]?.message ?? "unknown"}`);
  }

  return { extraction: parsed.data, model: visionModel, usage };
}

/** Narration layer for the assistant. Numbers are supplied by SQL, never by the model. */
export async function narrateFinancialAnswer(input: {
  question: string;
  verifiedFacts: string;
  history: { role: "user" | "assistant"; content: string }[];
}): Promise<string> {
  const openai = getOpenAI();
  const { assistantModel } = aiConfig();

  const response = await openai.chat.completions.create({
    model: assistantModel,
    temperature: 0.3,
    max_tokens: 600,
    messages: [
      {
        role: "system",
        content: `Anda adalah FINORA AI, asisten keuangan pribadi berbahasa Indonesia.
Anda menerima FAKTA TERVERIFIKASI yang dihitung dari database pengguna.
Aturan keras:
- Gunakan HANYA angka yang ada pada fakta. Jangan menghitung ulang, menebak, atau menambah angka baru.
- Jika sebuah informasi tidak ada pada fakta, katakan bahwa datanya belum tersedia.
- Jawab singkat (maksimal 6 kalimat), ramah, dan konkret. Format Rupiah seperti Rp1.250.000.
- Sebutkan periode analisis bila relevan.`,
      },
      {
        role: "user",
        content: `FAKTA TERVERIFIKASI:\n${input.verifiedFacts}\n\nPERTANYAAN PENGGUNA:\n${input.question}`,
      },
    ],
  });

  return response.choices[0]?.message?.content?.trim() ?? "";
}
