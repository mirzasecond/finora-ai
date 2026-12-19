import { ok, parseBody, route, searchParamsObject } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createTransaction, listTransactions } from "@/lib/services/transactions";
import { getSettings } from "@/lib/services/settings";
import { syncNotifications } from "@/lib/services/notifications";
import { transactionInputSchema } from "@/lib/validation";

export const GET = route(async (request: Request) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const params = searchParamsObject(request);
  const result = await listTransactions(
    user.id,
    {
      search: params.search,
      type: params.type as "income" | "expense" | "transfer" | undefined,
      walletId: params.walletId,
      categoryId: params.categoryId,
      from: params.from,
      to: params.to,
      minAmount: params.minAmount ? Number(params.minAmount) : undefined,
      maxAmount: params.maxAmount ? Number(params.maxAmount) : undefined,
      sort: (params.sort as "date_desc" | undefined) ?? "date_desc",
      page: params.page ? Number(params.page) : 1,
      pageSize: params.pageSize ? Number(params.pageSize) : 20,
    },
    settings.timezone,
  );
  return ok(result);
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const input = await parseBody(request, transactionInputSchema);
  const transaction = await createTransaction(user.id, input, { timezone: settings.timezone });

  await syncNotifications(user.id, {
    budgetWarning: settings.budgetWarningEnabled,
    billReminder: settings.billReminderEnabled,
    reportAvailable: settings.reportAvailableEnabled,
    savingsProgress: settings.savingsProgressEnabled,
  }).catch((error) => console.error("[transactions] notification sync failed", error));

  return ok(transaction, { status: 201 });
});
