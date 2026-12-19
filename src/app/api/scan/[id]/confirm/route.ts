import { db, schema } from "@/lib/db";
import { and, eq } from "drizzle-orm";

import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { badRequest, notFound } from "@/lib/errors";
import { createTransaction } from "@/lib/services/transactions";
import { getSettings } from "@/lib/services/settings";
import { getReceipt } from "@/lib/services/receipts";
import { scanConfirmSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const POST = route(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const { id } = await context.params;

  const [receipt] = await db
    .select({ id: schema.receipts.id, status: schema.receipts.status })
    .from(schema.receipts)
    .where(and(eq(schema.receipts.id, id), eq(schema.receipts.userId, user.id)))
    .limit(1);

  if (!receipt) throw notFound("Dokumen tidak ditemukan.");
  if (receipt.status === "confirmed") throw badRequest("Dokumen ini sudah dikonfirmasi menjadi transaksi.");
  if (receipt.status === "discarded") throw badRequest("Dokumen sudah dibuang.");

  const input = await parseBody(request, scanConfirmSchema);
  if (input.receiptId !== id) throw badRequest("ID dokumen tidak sesuai.");

  const transaction = await createTransaction(
    user.id,
    {
      type: input.type,
      amount: input.amount,
      walletId: input.walletId,
      transferWalletId: null,
      categoryId: input.categoryId,
      merchant: input.merchant ?? null,
      description: input.description ?? null,
      occurredAt: input.occurredAt,
      paymentMethod: input.paymentMethod ?? null,
      reference: input.reference ?? null,
      receiptId: id,
    },
    { timezone: settings.timezone, source: "scan" },
  );

  return ok({ transaction, receipt: await getReceipt(user.id, id) }, { status: 201 });
});
