import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { deleteWallet, updateWallet } from "@/lib/services/wallets";
import { walletUpdateSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  const input = await parseBody(request, walletUpdateSchema);
  const wallet = await updateWallet(user.id, id, input);
  return ok(wallet);
});

export const DELETE = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  await deleteWallet(user.id, id);
  return ok({ deleted: true });
});
