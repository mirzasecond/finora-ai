import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import { del, get, put } from "@vercel/blob";

import { storageConfig } from "@/lib/env";
import { badRequest } from "@/lib/errors";

export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];

export type StoredObject = {
  key: string;
  provider: "vercel-blob" | "local";
  size: number;
  mimeType: string;
};

const EXTENSION: Record<AllowedMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "application/pdf": "pdf",
};

/** Trusts magic bytes, not the client-supplied MIME type. */
export function detectMime(buffer: Buffer): AllowedMime | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    const brand = buffer.subarray(8, 12).toString("ascii");
    if (["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand)) return "image/heic";
  }
  return null;
}

export function hashBuffer(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function validateUpload(buffer: Buffer, declaredMime: string) {
  const config = storageConfig();
  const maxBytes = config.maxUploadMb * 1024 * 1024;
  if (buffer.length === 0) throw badRequest("Berkas kosong.");
  if (buffer.length > maxBytes) throw badRequest(`Ukuran berkas melebihi batas ${config.maxUploadMb} MB.`);

  const detected = detectMime(buffer);
  if (!detected) {
    throw badRequest("Format berkas tidak didukung. Unggah JPG, PNG, WEBP, HEIC, atau PDF.");
  }
  if (detected !== declaredMime) {
    throw badRequest("Isi berkas tidak sesuai dengan tipe yang dinyatakan.");
  }
  return detected;
}

/** Stores the receipt durably (Vercel Blob in production, local disk in dev). */
export async function storeReceipt(
  userId: string,
  buffer: Buffer,
  mimeType: AllowedMime,
): Promise<StoredObject> {
  const key = `receipts/${userId}/${randomUUID()}.${EXTENSION[mimeType]}`;
  const config = storageConfig();

  if (config.blobToken) {
    const blob = await put(key, buffer, {
      access: "private",
      token: config.blobToken,
      contentType: mimeType,
      addRandomSuffix: false,
    });
    return { key: blob.pathname, provider: "vercel-blob", size: buffer.length, mimeType };
  }

  const target = path.join(config.localRoot, key);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, buffer);
  return { key, provider: "local", size: buffer.length, mimeType };
}

/** Reads a private receipt. Callers must verify ownership first. */
export async function readReceipt(key: string, provider: string): Promise<Buffer> {
  const config = storageConfig();
  if (provider === "vercel-blob" && config.blobToken) {
    const result = await get(key, { access: "private", token: config.blobToken });
    if (!result || result.statusCode !== 200 || !result.stream) {
      throw badRequest("Berkas bukti tidak dapat dibaca dari penyimpanan.");
    }
    const chunks: Uint8Array[] = [];
    const reader = result.stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) chunks.push(value);
    }
    return Buffer.concat(chunks);
  }

  const target = path.join(config.localRoot, key);
  try {
    return await readFile(target);
  } catch {
    throw badRequest("Berkas bukti tidak ditemukan di penyimpanan.");
  }
}

export async function deleteReceiptObject(key: string, provider: string) {
  const config = storageConfig();
  if (provider === "vercel-blob" && config.blobToken) {
    await del(key, { token: config.blobToken }).catch(() => undefined);
    return;
  }
  await unlink(path.join(config.localRoot, key)).catch(() => undefined);
}

export function storageIsPersistent(): boolean {
  return Boolean(storageConfig().blobToken);
}
