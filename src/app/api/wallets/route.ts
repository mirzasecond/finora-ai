import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createWallet, listWalletsWithBalance } from "@/lib/services/wallets";
import { walletInputSchema } from "@/lib/validation";

export const GET = route(async () => {
  const user = await requireApiUser();
  return ok(await listWalletsWithBalance(user.id));
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, walletInputSchema);
  const wallet = await createWallet(user.id, input);
  return ok(wallet, { status: 201 });
});
