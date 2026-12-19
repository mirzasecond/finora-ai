import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { deleteTransaction, getTransaction, updateTransaction } from "@/lib/services/transactions";
import { getSettings } from "@/lib/services/settings";
import { transactionUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  return ok(await getTransaction(user.id, id));
});

export const PATCH = route(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const { id } = await context.params;
  const input = await parseBody(request, transactionUpdateSchema);
  return ok(await updateTransaction(user.id, id, input, settings.timezone));
});

export const DELETE = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  await deleteTransaction(user.id, id);
  return ok({ deleted: true });
});
