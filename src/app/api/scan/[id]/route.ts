import { ok, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { discardReceipt, extractAndUpdate, getReceipt } from "@/lib/services/receipts";

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  return ok(await getReceipt(user.id, id));
});

export const POST = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  return ok(await extractAndUpdate(user.id, id));
});

export const DELETE = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  await discardReceipt(user.id, id);
  return ok({ discarded: true });
});

// Unduh model OCR + proses gambar bisa melewati 10 detik pada permintaan pertama.
export const maxDuration = 60;
