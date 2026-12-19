import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createWallet, listWalletsWithBalance } from "@/lib/services/wallets";
import { updateProfile, updateSettings } from "@/lib/services/settings";
import { onboardingSchema } from "@/lib/validation";

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, onboardingSchema);

  const wallets = await listWalletsWithBalance(user.id);
  if (wallets.length === 0) {
    await createWallet(user.id, {
      name: input.walletName,
      type: input.walletType,
      provider: null,
      openingBalance: input.openingBalance,
      color: "#10b981",
      icon: input.walletType === "bank" ? "landmark" : input.walletType === "ewallet" ? "smartphone" : "wallet",
      notes: "Dompet pertama dibuat saat onboarding.",
    });
  }

  await updateProfile(user.id, { fullName: input.fullName, onboardingCompleted: true });
  await updateSettings(user.id, { currency: "IDR", timezone: "Asia/Jakarta" });

  return ok({ completed: true });
});
