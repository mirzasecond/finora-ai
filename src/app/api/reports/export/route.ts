import { ok, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { getSettings } from "@/lib/services/settings";
import { getMonthlyReport } from "@/lib/services/analytics";
import { isoDay, parseMonthKey } from "@/lib/time";
import { listAllTransactionsForExport } from "@/lib/services/transactions";
import { reportToPdf, transactionsToXlsx } from "@/lib/export";

export const dynamic = "force-dynamic";

export const GET = route(async (request: Request) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const url = new URL(request.url);
  const month = url.searchParams.get("month");
  const format = url.searchParams.get("format") ?? "pdf";
  const range = parseMonthKey(month ?? "", settings.timezone);

  if (format === "xlsx") {
    const rows = await listAllTransactionsForExport(
      user.id,
      { from: isoDay(range.start, settings.timezone), to: isoDay(range.end, settings.timezone), sort: "date_desc" },
      settings.timezone,
    );
    const buffer = await transactionsToXlsx(rows);
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="finora-laporan-${range.key}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "csv") {
    const rows = await listAllTransactionsForExport(
      user.id,
      { from: isoDay(range.start, settings.timezone), to: isoDay(range.end, settings.timezone), sort: "date_desc" },
      settings.timezone,
    );
    const { transactionsToCsv } = await import("@/lib/export");
    return new Response(transactionsToCsv(rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="finora-laporan-${range.key}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const report = await getMonthlyReport(user.id, range, settings.timezone);
  const pdf = await reportToPdf(report, user.name);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="finora-laporan-${range.key}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
});

export async function POST() {
  return ok({ hint: "Gunakan GET ?month=YYYY-MM&format=pdf|xlsx|csv" });
}
