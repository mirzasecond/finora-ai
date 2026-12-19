import { ok, route } from "@/lib/api";
import { badRequest } from "@/lib/errors";
import { requireApiUser } from "@/lib/session";
import { rateLimit } from "@/lib/rate-limit";
import { uploadReceipt } from "@/lib/services/receipts";
import { ALLOWED_MIME } from "@/lib/services/storage";
import { storageConfig } from "@/lib/env";

export const dynamic = "force-dynamic";
// Unduh model OCR + proses gambar bisa melewati 10 detik pada permintaan pertama.
export const maxDuration = 60;

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  rateLimit(`scan:${user.id}`, 20, 60 * 60 * 1000);

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    throw badRequest("Gunakan multipart/form-data dengan field 'file'.");
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Berkas tidak ditemukan pada permintaan.");

  const maxBytes = storageConfig().maxUploadMb * 1024 * 1024;
  if (file.size > maxBytes) throw badRequest(`Ukuran berkas melebihi ${storageConfig().maxUploadMb} MB.`);

  if (!ALLOWED_MIME.includes(file.type as (typeof ALLOWED_MIME)[number])) {
    throw badRequest("Format tidak didukung. Gunakan JPG, PNG, WEBP, HEIC, atau PDF.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const receipt = await uploadReceipt(user.id, {
    buffer,
    fileName: file.name || "struk",
    mimeType: file.type,
  });

  return ok(receipt, { status: 201 });
});
