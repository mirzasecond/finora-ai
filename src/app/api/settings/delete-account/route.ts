import { eq } from "drizzle-orm";

import { db, schema } from "@/lib/db";
import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { badRequest } from "@/lib/errors";
import { deleteReceiptObject } from "@/lib/services/storage";
import { z } from "zod";

const confirmSchema = z.object({ confirm: z.literal("HAPUS AKUN") });

/** Permanently deletes the account and every owned record (FK cascades). */
export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  await parseBody(request, confirmSchema);

  const receipts = await db
    .select({ id: schema.receipts.id, fileKey: schema.receipts.fileKey, provider: schema.receipts.storageProvider })
    .from(schema.receipts)
    .where(eq(schema.receipts.userId, user.id));

  for (const receipt of receipts) {
    await deleteReceiptObject(receipt.fileKey, receipt.provider).catch(() => undefined);
  }

  const deleted = await db.delete(schema.users).where(eq(schema.users.id, user.id)).returning({ id: schema.users.id });
  if (!deleted.length) throw badRequest("Akun tidak ditemukan.");

  return ok({ deleted: true });
});
