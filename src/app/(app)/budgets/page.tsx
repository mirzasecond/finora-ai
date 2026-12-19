import { ChartPie } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { MonthSwitcher } from "@/components/app/month-switcher";
import { StatCard } from "@/components/app/stat-card";
import { BudgetActions, BudgetDialog } from "@/components/budgets/budget-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { currentMonth, parseMonthKey } from "@/lib/time";
import { getBudgetsWithSpent } from "@/lib/services/analytics";
import { listCategories } from "@/lib/services/categories";
import { getSettings } from "@/lib/services/settings";

export const metadata = { title: "Anggaran" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ month?: string; new?: string }>;

export default async function BudgetsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireOnboardedUser();
  const settings = await getSettings(user.id);
  const params = await searchParams;
  const range = params.month ? parseMonthKey(params.month, settings.timezone) : currentMonth(settings.timezone);

  const [budgets, categories] = await Promise.all([
    getBudgetsWithSpent(user.id, range),
    listCategories(user.id, "expense"),
  ]);

  const usedCategories = new Set(budgets.map((budget) => budget.categoryId));
  const available = categories.filter((category) => !usedCategories.has(category.id)).map((category) => ({ id: category.id, name: category.name }));
  const totalAmount = budgets.reduce((acc, budget) => acc + budget.amount, 0);
  const totalSpent = budgets.reduce((acc, budget) => acc + budget.spent, 0);
  const remaining = totalAmount - totalSpent;
  const overall = totalAmount > 0 ? Math.round((totalSpent / totalAmount) * 1000) / 10 : 0;
  const alertCount = budgets.filter((budget) => budget.progress >= 70).length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Keuangan"
        title="Anggaran"
        description="Tetapkan batas pengeluaran per kategori. Peringatan muncul pada 70%, kritis di 90%, dan terlampaui di 100%."
        actions={
          <>
            <MonthSwitcher monthKey={range.key} basePath="/budgets" allowFuture />
            <BudgetDialog categories={available} month={range.key} defaultOpen={params.new === "1"} />
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total anggaran" value={formatIDR(totalAmount)} hint={`${budgets.length} kategori`} icon={<ChartPie className="size-4" aria-hidden />} />
        <StatCard label="Terpakai" value={formatIDR(totalSpent)} hint={`${overall}% dari anggaran`} tone="warning" />
        <StatCard label="Sisa" value={formatIDR(Math.max(remaining, 0))} tone={remaining >= 0 ? "positive" : "negative"} hint={remaining < 0 ? `Melebihi ${formatIDR(Math.abs(remaining))}` : "Masih tersedia"} />
        <StatCard label="Perlu perhatian" value={`${alertCount}`} hint="Anggaran ≥ 70% terpakai" tone={alertCount ? "warning" : undefined} />
      </div>

      {budgets.length === 0 ? (
        <EmptyState
          icon={ChartPie}
          title="Belum ada anggaran bulan ini"
          description="Buat anggaran per kategori untuk memantau pengeluaran dan menerima peringatan otomatis."
          action={{ label: "Buat anggaran", href: `/budgets?month=${range.key}&new=1` }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {budgets.map((budget) => (
            <Card key={budget.id}>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <CardTitle className="flex items-center gap-2">
                    <span className="size-2 rounded-full" style={{ background: budget.color }} aria-hidden />
                    {budget.categoryName}
                  </CardTitle>
                  <p className="text-[11px] text-muted">
                    {formatIDR(budget.spent)} dari {formatIDR(budget.amount)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Badge
                    tone={
                      budget.status === "exceeded" ? "danger" : budget.status === "critical" ? "danger" : budget.status === "warning" ? "warning" : "success"
                    }
                  >
                    {budget.status === "exceeded"
                      ? "Terlampaui"
                      : budget.status === "critical"
                        ? "Kritis"
                        : budget.status === "warning"
                          ? "Waspada"
                          : "Aman"}
                  </Badge>
                  <BudgetActions budget={{ id: budget.id, categoryName: budget.categoryName, amount: budget.amount }} />
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                <Progress
                  value={budget.progress}
                  tone={budget.status === "exceeded" || budget.status === "critical" ? "danger" : budget.status === "warning" ? "warning" : "accent"}
                />
                <div className="flex justify-between text-[11px]">
                  <span className="tabular text-muted">{budget.progress}% terpakai</span>
                  <span className={budget.remaining < 0 ? "tabular text-danger" : "tabular text-muted"}>
                    {budget.remaining < 0 ? `Lewat ${formatIDR(Math.abs(budget.remaining))}` : `Sisa ${formatIDR(budget.remaining)}`}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="pt-4 text-[11px] leading-relaxed text-muted">
          <strong className="font-medium text-foreground">Cara kerja:</strong> progres anggaran dihitung dari transaksi
          pengeluaran berkategori pada bulan yang dipilih. Transfer dan pemasukan tidak memengaruhi progres. Anggaran tidak
          otomatis menyalin ke bulan baru — buat anggaran baru per periode.
        </CardContent>
      </Card>
    </div>
  );
}

