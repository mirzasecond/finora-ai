import "server-only";

import path from "node:path";

import { createCanvas } from "@napi-rs/canvas";
import sharp from "sharp";
import { createWorker, type Worker } from "tesseract.js";

import { storageConfig } from "@/lib/env";
import { badRequest } from "@/lib/errors";

/**
 * OCR lokal (Tesseract, WASM) + ekstraksi teks PDF (pdf.js).
 *
 * Tidak memanggil layanan pihak ketiga: seluruh proses berjalan di proses Node
 * aplikasi. Model bahasa Tesseract diunduh sekali ke cache lokal.
 */

export type OcrResult = {
  text: string;
  confidence: number;
  engine: string;
  pages: number;
};

let workerPromise: Promise<Worker> | null = null;
let jobQueue: Promise<unknown> = Promise.resolve();

function ocrLang(): string {
  return process.env.OCR_LANG?.trim() || "ind+eng";
}

function cacheDir(): string {
  const explicit = process.env.OCR_CACHE_DIR;
  if (explicit) return explicit;
  // Model bahasa Tesseract harus diunduh ke direktori yang bisa ditulis.
  return path.join(storageConfig().localRoot, "tessdata");
}

async function getWorker(): Promise<Worker> {
  if (!workerPromise) {
    workerPromise = createWorker(ocrLang(), 1, {
      cachePath: cacheDir(),
      logger: () => undefined,
    }).catch((error) => {
      workerPromise = null;
      throw error;
    });
  }
  return workerPromise;
}

/**
 * Batas waktu OCR. Tanpa ini, kegagalan memuat worker akan menggantung sampai
 * fungsi serverless dibunuh (504). Dengan batas waktu, pengguna mendapat pesan
 * jelas dan dapat mengisi data secara manual.
 */
function ocrTimeoutMs(): number {
  return Number(process.env.OCR_TIMEOUT_MS ?? (process.env.VERCEL ? "35000" : "60000"));
}

function withDeadline<T>(promise: Promise<T>, label: string): Promise<T> {
  const limit = ocrTimeoutMs();
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      const timer = setTimeout(() => {
        reject(badRequest(`OCR melewati batas waktu ${Math.round(limit / 1000)} detik (${label}). Mesin OCR tidak tersedia di lingkungan ini — isi data transaksi secara manual, atau atur OPENAI_API_KEY untuk memakai AI Vision.`));
      }, limit);
      // Jangan menahan proses hidup hanya karena timer ini.
      if (typeof timer.unref === "function") timer.unref();
    }),
  ]);
}

/** Serialisasi pekerjaan OCR: satu worker menangani satu gambar pada satu waktu. */
async function recognizeQueued(image: Buffer): Promise<{ text: string; confidence: number }> {
  const worker = await withDeadline(getWorker(), "memuat worker");
  const job = withDeadline(jobQueue.then(() => worker.recognize(image)), "membaca dokumen");
  jobQueue = job.then(
    () => undefined,
    () => undefined,
  );
  const { data } = await job;
  return { text: data.text ?? "", confidence: Number(data.confidence ?? 0) };
}

/** Prapemrosesan gambar agar OCR stabil untuk foto struk dan tangkapan layar. */
async function prepareImage(buffer: Buffer): Promise<Buffer> {
  try {
    return await sharp(buffer, { failOn: "none", limitInputPixels: 60_000_000 })
      .rotate()
      .grayscale()
      .normalise()
      .resize({ width: 2200, height: 2200, fit: "inside", withoutEnlargement: true })
      .sharpen({ sigma: 0.8 })
      .png()
      .toBuffer();
  } catch {
    throw badRequest(
      "Gambar tidak dapat diproses. Format HEIC mungkin belum didukung mesin lokal — ubah ke JPG atau PNG lalu unggah kembali.",
    );
  }
}

type PdfText = { text: string; pages: number };

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  return pdfjs;
}

/** Mengambil lapisan teks PDF (untuk invoice/e-struk digital). */
async function pdfTextLayer(buffer: Buffer): Promise<PdfText> {
  const pdfjs = await loadPdfjs();
  const document = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;

  const pages = Math.min(document.numPages, 3);
  const chunks: string[] = [];

  for (let index = 1; index <= pages; index += 1) {
    const page = await document.getPage(index);
    const content = await page.getTextContent();
    const rows = new Map<number, Array<{ x: number; text: string }>>();

    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const transform = (item as { transform?: number[] }).transform ?? [1, 0, 0, 1, 0, 0];
      const y = Math.round(transform[5] ?? 0);
      const x = transform[4] ?? 0;
      const row = rows.get(y) ?? [];
      row.push({ x, text: item.str });
      rows.set(y, row);
    }

    const ordered = [...rows.entries()]
      .sort((a, b) => b[0] - a[0])
      .map(([, cells]) =>
        cells
          .sort((a, b) => a.x - b.x)
          .map((cell) => cell.text)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter(Boolean);

    chunks.push(ordered.join("\n"));
  }

  return { text: chunks.join("\n"), pages };
}

/** Merender halaman PDF hasil pindai menjadi gambar agar bisa di-OCR. */
async function pdfToImages(buffer: Buffer, maxPages = 2): Promise<Buffer[]> {
  const pdfjs = await loadPdfjs();
  const document = await pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    disableFontFace: true,
  }).promise;

  const pages = Math.min(document.numPages, maxPages);
  const images: Buffer[] = [];

  for (let index = 1; index <= pages; index += 1) {
    const page = await document.getPage(index);
    const viewport = page.getViewport({ scale: 2.2 });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext("2d");
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;
    images.push(canvas.toBuffer("image/png"));
  }

  return images;
}

export async function extractDocumentText(input: { buffer: Buffer; mimeType: string }): Promise<OcrResult> {
  const { buffer, mimeType } = input;

  if (mimeType === "application/pdf") {
    let layer: PdfText | null = null;
    try {
      layer = await pdfTextLayer(buffer);
    } catch {
      layer = null;
    }

    if (layer && layer.text.replace(/\s/g, "").length >= 40) {
      return { text: layer.text, confidence: 100, engine: "pdf-text-layer", pages: layer.pages };
    }

    const images = await pdfToImages(buffer);
    if (!images.length) {
      throw badRequest("PDF tidak memiliki halaman yang dapat dibaca.");
    }

    const results: string[] = [];
    let confidence = 0;
    for (const image of images) {
      const prepared = await prepareImage(image);
      const ocr = await recognizeQueued(prepared);
      results.push(ocr.text);
      confidence = Math.max(confidence, ocr.confidence);
    }

    return {
      text: results.join("\n"),
      confidence,
      engine: `local-ocr (pdf→image, ${ocrLang()})`,
      pages: images.length,
    };
  }

  const prepared = await prepareImage(buffer);
  const ocr = await recognizeQueued(prepared);
  return { text: ocr.text, confidence: ocr.confidence, engine: `local-ocr (${ocrLang()})`, pages: 1 };
}

export async function warmUpOcr(): Promise<void> {
  await getWorker();
}

export async function shutdownOcr(): Promise<void> {
  if (!workerPromise) return;
  const worker = await workerPromise.catch(() => null);
  workerPromise = null;
  await worker?.terminate().catch(() => undefined);
}
