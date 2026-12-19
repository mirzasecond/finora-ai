import "server-only";

import { isAiConfigured, optionalEnv } from "@/lib/env";

export type ReceiptEngineName = "openai" | "local" | "none";

/**
 * Pemilihan mesin ekstraksi dokumen.
 *
 * - `OPENAI_API_KEY` ada            → AI Vision (OpenAI)
 * - tidak ada kunci                 → mesin lokal (Tesseract OCR + parser Indonesia)
 * - `RECEIPT_ENGINE=local`          → paksa mesin lokal walau kunci tersedia
 * - `RECEIPT_ENGINE=off`            → matikan ekstraksi (hanya unggah + isi manual)
 */
export function activeReceiptEngine(): ReceiptEngineName {
  const forced = optionalEnv("RECEIPT_ENGINE")?.toLowerCase();

  if (forced === "local") return "local";
  if (forced === "off" || forced === "none") return "none";
  if (forced === "openai") return isAiConfigured() ? "openai" : "none";

  return isAiConfigured() ? "openai" : "local";
}

export function engineLabel(engine: ReceiptEngineName): string {
  if (engine === "openai") return "AI Vision (OpenAI)";
  if (engine === "local") return "Mesin lokal (OCR)";
  return "Ekstraksi tidak aktif";
}

export function engineDescription(engine: ReceiptEngineName): string {
  if (engine === "openai") {
    return "Dokumen dibaca model vision. Hasil tetap harus kamu tinjau sebelum disimpan.";
  }
  if (engine === "local") {
    return "Dokumen dibaca OCR lokal (Tesseract, tanpa API pihak ketiga) lalu diurai dengan aturan struk Indonesia. Periksa hasilnya sebelum menyimpan.";
  }
  return "Ekstraksi otomatis dimatikan. Unggah dokumen lalu isi data transaksi secara manual.";
}

export const LOCAL_ENGINE_MODEL = "local-ocr:v1:tesseract+parser-id";
