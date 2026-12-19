import { route, searchParamsObject } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { getSettings } from "@/lib/services/settings";
import { listAllTransactionsForExport } from "@/lib/services/transactions";
import { transactionsToCsv, transactionsToXlsx } from "@/lib/export";

export const dynamic = "force-dynamic";

export const GET = route(async (request: Request) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const params = searchParamsObject(request);
  const format = params.format === "xlsx" ? "xlsx" : "csv";

  const filters = {
    search: params.search,
    type: params.type as "income" | "expense" | "transfer" | undefined,
    walletId: params.walletId,
    categoryId: params.categoryId,
    from: params.from,
    to: params.to,
    sort: "date_desc" as const,
  };

  const rows = await listAllTransactionsForExport(user.id, filters, settings.timezone);
  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "xlsx") {
    const buffer = await transactionsToXlsx(rows);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="finora-transaksi-${stamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return new Response(transactionsToCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="finora-transaksi-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
});
