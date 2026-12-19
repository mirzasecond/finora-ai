import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { addDebtPayment, listDebtPayments } from "@/lib/services/debts";
import { getSettings } from "@/lib/services/settings";
import { debtPaymentSchema } from "@/lib/validation";

export const GET = route(async (request: Request) => {
  const user = await requireApiUser();
  const debtId = new URL(request.url).searchParams.get("debtId");
  if (!debtId) throw new Error("debtId wajib diisi.");
  return ok(await listDebtPayments(user.id, debtId));
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const input = await parseBody(request, debtPaymentSchema);
  return ok(await addDebtPayment(user.id, input, settings.timezone), { status: 201 });
});
