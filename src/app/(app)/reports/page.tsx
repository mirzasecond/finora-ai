import Link from "next/link";
import { Download, FileText, Sparkles, TrendingDown, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { MonthSwitcher } from "@/components/app/month-switcher";
import { StatCard, MiniStat } from "@/components/app/stat-card";
import { DailySpendChart, ExpenseDonut, TrendChart } from "@/components/charts/finance-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { currentMonth, formatDateID, formatDateTimeID, parseMonthKey, recentMonths } from "@/lib/time";
import { getMonthlyReport, getMonthlyTrend } from "@/lib/services/analytics";
import { getSettings } from "@/lib/services/settings";


export const metadata = { title: "Laporan" };
export const dynamic = "force-dynamic";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requireOnboardedUser();
  const settings = await getSettings(user.id);
  const params = await searchParams;
  const range = params.month ? parseMonthKey(params.month, settings.timezone) : currentMonth(settings.timezone);

  const [report, trend] = await Promise.all([
    getMonthlyReport(user.id, range, settings.timezone),
    getMonthlyTrend(user.id, recentMonths(6, settings.timezone), settings.timezone),
  ]);

  const summary = buildReportSummary({
    label: report.range.label,
    income: report.summary.income,
    expense: report.summary.expense,
    net: report.summary.net,
    previousExpense: report.previous.expense,
    savingsRate: report.savingsRate,
    dailyAverage: report.averageDailyExpense,
    categories: report.categories.map((category) => ({ name: category.name, total: category.total, share: category.share })),
    largest: report.largest ? { amount: report.largest.amount, merchant: report.largest.merchant } : null,
  });

  const expenseChange = report.previous.expense > 0 ? ((report.summary.expense - report.previous.expense) / report.previous.expense) * 100 : null;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inteligensi"
        title="Laporan keuangan"
        description={`Analisis ${range.label} — dihitung dari ${report.summary.transactionCount} transaksi pada zona waktu ${settings.timezone}.`}
        actions={
          <>
            <MonthSwitcher monthKey={range.key} basePath="/reports" />
            <Button asChild variant="outline" size="sm">
              <Link href={`/api/reports/export?month=${range.key}&format=pdf`}>
                <FileText className="size-3.5" aria-hidden /> PDF
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/api/reports/export?month=${range.key}&format=xlsx`}>
                <Download className="size-3.5" aria-hidden /> Excel
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Pemasukan" value={formatIDR(report.summary.income)} hint={range.label} tone="positive" icon={<TrendingUp className="size-4" aria-hidden />} />
        <StatCard
          label="Pengeluaran"
          value={formatIDR(report.summary.expense)}
          delta={expenseChange === null ? null : { value: expenseChange, label: "vs bulan lalu" }}
          tone="negative"
          icon={<TrendingDown className="size-4" aria-hidden />}
        />
        <StatCard label="Arus kas bersih" value={formatIDR(report.summary.net)} tone={report.summary.net >= 0 ? "positive" : "negative"} />
        <StatCard label="Rasio tabungan" value={`${report.savingsRate}%`} hint={`Rata-rata harian ${formatIDR(report.averageDailyExpense)}`} />
      </div>

      {report.summary.transactionCount === 0 ? (
        <EmptyState
          icon={FileText}
          title="Belum ada transaksi pada periode ini"
          description="Laporan akan terisi otomatis setelah kamu mencatat atau mengonfirmasi transaksi."
          action={{ label: "Tambah transaksi", href: "/transactions?new=1" }}
        />
      ) : null}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Tren 6 bulan</CardTitle>
            <Badge tone="neutral">Pemasukan vs pengeluaran</Badge>
          </CardHeader>
          <CardContent>
            <TrendChart data={trend.map((point) => ({ label: point.label, income: point.income, expense: point.expense }))} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Komposisi kategori</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {report.categories.length ? (
              <>
                <ExpenseDonut data={report.categories.slice(0, 6).map((category) => ({ name: category.name, total: category.total, color: category.color, share: category.share }))} />
                <ul className="space-y-1.5">
                  {report.categories.slice(0, 5).map((category) => (
                    <li key={category.name} className="flex items-center gap-2 text-[11px]">
                      <span className="size-2 rounded-full" style={{ background: category.color }} aria-hidden />
                      <span className="flex-1 truncate text-muted">{category.name}</span>
                      <span className="tabular text-foreground">{formatIDR(category.total)}</span>
                      <span className="w-8 text-right text-muted-dim">{category.share}%</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="py-8 text-center text-[11px] text-muted">Belum ada pengeluaran.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pengeluaran harian</CardTitle>
            <p className="text-[11px] text-muted">Total {formatIDR(report.summary.expense)} / {report.totalDays} hari</p>
          </CardHeader>
          <CardContent>
            <DailySpendChart data={report.daily.map((point) => ({ day: point.day, expense: point.expense }))} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Metrik kunci</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            <MiniStat label="Rata-rata harian" value={formatIDR(report.averageDailyExpense)} />
            <MiniStat label="Transaksi" value={`${report.summary.transactionCount}`} />
            <MiniStat label="Kategori teratas" value={report.categories[0]?.name ?? "—"} />
            <MiniStat
              label="Transaksi terbesar"
              value={report.largest ? formatIDR(report.largest.amount) : "—"}
              tone="negative"
            />
            <MiniStat label="Bulan sebelumnya" value={formatIDR(report.previous.expense)} />
            <MiniStat label="Selisih" value={formatIDR(report.summary.expense - report.previous.expense)} tone={report.summary.expense > report.previous.expense ? "negative" : "positive"} />
          </CardContent>
        </Card>
      </div>

      <Card className="panel">
        <CardHeader className="flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-accent" aria-hidden />
            <CardTitle>Ringkasan otomatis</CardTitle>
          </div>
          <Badge tone="success">Dari data terverifikasi</Badge>
        </CardHeader>
        <CardContent className="space-y-3 text-[12.5px] leading-relaxed text-muted">
          {summary.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Sumber pemasukan</CardTitle>
          </CardHeader>
          <CardContent>
            {report.incomeCategories.length ? (
              <ul className="space-y-2">
                {report.incomeCategories.map((category) => (
                  <li key={category.name} className="flex items-center justify-between text-[11px]">
                    <span className="text-muted">{category.name}</span>
                    <span className="tabular text-foreground">{formatIDR(category.total)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-6 text-center text-[11px] text-muted">Belum ada pemasukan tercatat.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Rincian terbesar</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-[11px] text-muted">
            {report.largest ? (
              <>
                <p className="text-foreground">
                  {report.largest.merchant ?? "Tanpa merchant"} — {formatIDR(report.largest.amount)}
                </p>
                <p>{formatDateTimeID(report.largest.occurredAt)}</p>
              </>
            ) : (
              <p>Belum ada pengeluaran pada periode ini.</p>
            )}
            <p className="pt-2 text-[10px] text-muted-dim">
              Laporan dibuat {formatDateID(new Date())} · periode {range.label}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function buildReportSummary(input: {
  label: string;
  income: number;
  expense: number;
  net: number;
  previousExpense: number;
  savingsRate: number;
  dailyAverage: number;
  categories: Array<{ name: string; total: number; share: number }>;
  largest: { amount: number; merchant: string | null } | null;
}): string[] {
  const top = input.categories[0];
  const lines: string[] = [];
  lines.push(
    `Pada ${input.label}, pemasukan tercatat ${formatIDR(input.income)} dan pengeluaran ${formatIDR(input.expense)}. Arus kas bersih ${formatIDR(input.income - input.expense)} dengan rasio tabungan ${input.savingsRate}%.`,
  );
  if (top) {
    lines.push(
      `Kategori pengeluaran terbesar adalah ${top.name} sebesar ${formatIDR(top.total)} (${top.share}% dari total pengeluaran bulan ini).`,
    );
  }
  if (input.previousExpense > 0) {
    const change = ((input.expense - input.previousExpense) / input.previousExpense) * 100;
    lines.push(
      `Dibanding bulan sebelumnya (${formatIDR(input.previousExpense)}), pengeluaran ${change >= 0 ? "naik" : "turun"} ${Math.abs(change).toFixed(1)}%.`,
    );
  }
  lines.push(`Rata-rata pengeluaran harian ${formatIDR(input.dailyAverage)}.`);
  if (input.largest) {
    lines.push(`Transaksi terbesar ${formatIDR(input.largest.amount)}${input.largest.merchant ? ` di ${input.largest.merchant}` : ""}.`);
  }
  return lines;
}
