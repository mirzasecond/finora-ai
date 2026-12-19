import Link from "next/link";
import {
  ArrowRight,
  Bot,
  ChartPie,
  Lightbulb,
  Plus,
  ScanLine,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { StatCard, MiniStat } from "@/components/app/stat-card";
import { CashflowChart, DailySpendChart, ExpenseDonut } from "@/components/charts/finance-charts";
import { Money } from "@/components/finance/money";
import { TransactionItem } from "@/components/finance/transaction-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { currentMonth, daysInMonth, isoDay, recentMonths, shiftMonth } from "@/lib/time";
import {
  getBudgetsWithSpent,
  getDailySeries,
  getExpenseByCategory,
  getMonthlyTrend,
  getPeriodSummary,
} from "@/lib/services/analytics";
import { generateInsights } from "@/lib/services/insights";
import { listTransactions } from "@/lib/services/transactions";
import { listWalletsWithBalance, getTotalBalance } from "@/lib/services/wallets";
import { getSettings } from "@/lib/services/settings";
import { parseMonthKey } from "@/lib/time";
import { syncNotifications } from "@/lib/services/notifications";
import { getFinancialHealth } from "@/lib/services/health";
import { listGoals } from "@/lib/services/goals";

export const metadata = { title: "Dasbor" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{ month?: string }>;

export default async function DashboardPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireOnboardedUser();
  const settings = await getSettings(user.id);
  const { month } = await searchParams;
  const range = month ? parseMonthKey(month, settings.timezone) : currentMonth(settings.timezone);
  const todayKey = isoDay(new Date(), settings.timezone);
  const daysElapsed = todayKey.startsWith(range.key) ? Number(todayKey.slice(8, 10)) : daysInMonth(range);

  const [summary, previous, totalBalance, wallets, categories, daily, trend, budgets, recent, insights, health, goals] =
    await Promise.all([
      getPeriodSummary(user.id, range.start, range.end),
      getPeriodSummary(user.id, range.prevStart, range.prevEnd),
      getTotalBalance(user.id),
      listWalletsWithBalance(user.id),
      getExpenseByCategory(user.id, range.start, range.end),
      getDailySeries(user.id, range.start, range.end, settings.timezone),
      getMonthlyTrend(user.id, recentMonths(6, settings.timezone), settings.timezone),
      getBudgetsWithSpent(user.id, range),
      listTransactions(user.id, { page: 1, pageSize: 6 }, settings.timezone),
      generateInsights(user.id, range, settings.timezone),
      getFinancialHealth(user.id, settings.timezone),
      listGoals(user.id),
    ]);

  await syncNotifications(user.id, {
    budgetWarning: settings.budgetWarningEnabled,
    billReminder: settings.billReminderEnabled,
    reportAvailable: settings.reportAvailableEnabled,
    savingsProgress: settings.savingsProgressEnabled,
  }).catch((error) => console.error("[dashboard] notification sync failed", error));

  const isNewUser = wallets.length === 0 && recent.total === 0;
  const deltaPct = (current: number, prev: number) => (prev > 0 ? ((current - prev) / prev) * 100 : null);
  const expenseDelta = deltaPct(summary.expense, previous.expense);
  const incomeDelta = deltaPct(summary.income, previous.income);
  const budgetTotal = budgets.reduce((acc, budget) => acc + budget.amount, 0);
  const budgetSpent = budgets.reduce((acc, budget) => acc + budget.spent, 0);
  const activeGoals = goals.filter((goal) => goal.status !== "achieved");

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Ringkasan keuangan"
        title={`Selamat datang, ${user.name.split(" ")[0]}`}
        description={`Ringkasan ${range.label} — ${summary.transactionCount} transaksi tercatat${budgets.length ? `, ${budgets.length} anggaran aktif` : ""}.`}
        actions={
          <>
            <MonthSwitcherInline range={range.key} />
            <Button asChild variant="secondary" size="sm">
              <Link href="/scan">
                <ScanLine className="size-4" aria-hidden /> Pindai Struk
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/transactions?new=1">
                <Plus className="size-4" aria-hidden /> Transaksi
              </Link>
            </Button>
          </>
        }
      />

      {isNewUser ? (
        <Card className="panel overflow-hidden">
          <CardContent className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl space-y-2">
              <Badge tone="success">
                <Sparkles className="size-3" aria-hidden /> Mulai di sini
              </Badge>
              <h2 className="text-lg font-semibold tracking-tight">Keuanganmu masih kosong — dan itu normal.</h2>
              <p className="text-xs leading-relaxed text-muted">
                Buat dompet pertamamu, lalu catat satu transaksi atau pindai struk. Semua angka di dasbor akan dihitung
                otomatis dari transaksi yang kamu konfirmasi.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/wallets?new=1">
                  <Wallet className="size-4" aria-hidden /> Buat Dompet
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/scan">Pindai Struk</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ringkasan finansial">
        <StatCard
          label="Total Saldo"
          value={formatIDR(totalBalance)}
          hint={`${wallets.filter((wallet) => !wallet.isArchived).length} dompet aktif`}
          icon={<Wallet className="size-4" aria-hidden />}
        />
        <StatCard
          label={`Pemasukan ${range.short}`}
          value={formatIDR(summary.income)}
          delta={incomeDelta === null ? null : { value: incomeDelta, label: "vs bulan lalu" }}
          tone="positive"
          icon={<TrendingUp className="size-4" aria-hidden />}
        />
        <StatCard
          label={`Pengeluaran ${range.short}`}
          value={formatIDR(summary.expense)}
          delta={expenseDelta === null ? null : { value: expenseDelta, label: "vs bulan lalu" }}
          tone="negative"
          icon={<TrendingDown className="size-4" aria-hidden />}
        />
        <StatCard
          label="Arus Kas Bersih"
          value={formatIDR(summary.net)}
          hint={summary.net >= 0 ? "Surplus bulan ini" : "Defisit bulan ini"}
          tone={summary.net >= 0 ? "positive" : "negative"}
          icon={<ChartPie className="size-4" aria-hidden />}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="min-w-0 xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Arus kas 6 bulan</CardTitle>
              <p className="text-[11px] text-muted">Pemasukan vs pengeluaran per bulan</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/reports">
                Laporan <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            <CashflowChart data={trend.map((point) => ({ label: point.label, income: point.income, expense: point.expense }))} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Komposisi pengeluaran</CardTitle>
            <p className="text-[11px] text-muted">Berdasarkan kategori, {range.label}</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {categories.length ? (
              <>
                <ExpenseDonut data={categories.slice(0, 6).map((category) => ({ name: category.name, total: category.total, color: category.color, share: category.share }))} />
                <ul className="space-y-2">
                  {categories.slice(0, 4).map((category) => (
                    <li key={category.name} className="flex items-center gap-2 text-[11px]">
                      <span className="size-2 rounded-full" style={{ background: category.color }} aria-hidden />
                      <span className="flex-1 truncate text-muted">{category.name}</span>
                      <span className="tabular text-foreground">{formatIDR(category.total)}</span>
                      <span className="w-9 text-right tabular text-muted-dim">{category.share}%</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <EmptyState
                icon={ChartPie}
                title="Belum ada pengeluaran"
                description="Pindai struk pertamamu atau tambah transaksi untuk melihat komposisi pengeluaran."
                action={{ label: "Tambah transaksi", href: "/transactions?new=1" }}
              />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="min-w-0 xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Insight FINORA AI</CardTitle>
              <p className="text-[11px] text-muted">Dihitung dari transaksi terverifikasi</p>
            </div>
            <Badge tone="success">
              <Sparkles className="size-3" aria-hidden /> {insights.length} insight
            </Badge>
          </CardHeader>
          <CardContent className="space-y-2">
            {insights.map((insight) => (
              <Link
                key={insight.id}
                href={insight.href ?? "/reports"}
                className="flex items-start gap-3 rounded-xl border border-border bg-card-soft p-3 transition-colors hover:border-border-strong"
              >
                <span
                  className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${
                    insight.tone === "critical"
                      ? "bg-danger-soft text-danger"
                      : insight.tone === "warning"
                        ? "bg-warning-soft text-warning"
                        : insight.tone === "positive"
                          ? "bg-accent-soft text-accent"
                          : "bg-info-soft text-info"
                  }`}
                >
                  <Lightbulb className="size-3.5" aria-hidden />
                </span>
                <span className="space-y-0.5">
                  <span className="block text-[12.5px] font-medium text-foreground">{insight.title}</span>
                  <span className="block text-[11px] leading-relaxed text-muted">{insight.message}</span>
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Kesehatan finansial</CardTitle>
              <Badge tone={health.insufficient ? "neutral" : (health.score ?? 0) >= 70 ? "success" : (health.score ?? 0) >= 55 ? "warning" : "danger"}>
                {health.grade}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-end gap-2">
                <p className="tabular text-3xl font-semibold text-foreground">{health.score ?? "—"}</p>
                <p className="pb-1 text-[11px] text-muted">/ 100</p>
              </div>
              <p className="text-[11px] leading-relaxed text-muted">
                {health.insufficient
                  ? "Butuh lebih banyak data untuk menghitung skor."
                  : health.recommendations[0] ?? "Skor dihitung dari rasio tabungan, pengeluaran, anggaran, dan dana darurat."}
              </p>
              <Button asChild variant="outline" size="sm" className="w-full">
                <Link href="/health">Lihat rincian</Link>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Anggaran bulan ini</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {budgets.length ? (
                <>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-muted">
                      <span>Terpakai</span>
                      <span className="tabular">
                        {formatIDR(budgetSpent)} / {formatIDR(budgetTotal)}
                      </span>
                    </div>
                    <Progress
                      value={budgetTotal > 0 ? (budgetSpent / budgetTotal) * 100 : 0}
                      tone={budgetSpent > budgetTotal ? "danger" : "accent"}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <MiniStat label="Sisa anggaran" value={formatIDR(Math.max(budgetTotal - budgetSpent, 0))} />
                    <MiniStat label="Rata-rata harian" value={formatIDR(summary.expense / Math.max(daysElapsed, 1))} />
                  </div>
                  <Button asChild variant="ghost" size="sm" className="w-full">
                    <Link href="/budgets">Kelola anggaran</Link>
                  </Button>
                </>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-muted">Belum ada anggaran bulan ini.</p>
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link href="/budgets?new=1">Buat anggaran</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        <Card className="min-w-0 xl:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Transaksi terbaru</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/transactions">
                Semua <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-0">
            {recent.items.length ? (
              <div className="divide-y divide-border">
                {recent.items.map((transaction) => (
                  <TransactionItem key={transaction.id} transaction={transaction} />
                ))}
              </div>
            ) : (
              <EmptyState
                icon={Wallet}
                title="Belum ada transaksi"
                description="Catat pemasukan atau pengeluaran pertamamu untuk memulai analisis."
                action={{ label: "Tambah transaksi", href: "/transactions?new=1" }}
              />
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Aksi cepat</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2">
              <QuickAction href="/transactions?new=1" icon={<Plus className="size-4" />} label="Tambah" />
              <QuickAction href="/scan" icon={<ScanLine className="size-4" />} label="Pindai" />
              <QuickAction href="/assistant" icon={<Bot className="size-4" />} label="Tanya AI" />
              <QuickAction href="/budgets?new=1" icon={<ChartPie className="size-4" />} label="Anggaran" />
              <QuickAction href="/goals?new=1" icon={<Target className="size-4" />} label="Target" />
              <QuickAction href="/wallets" icon={<Wallet className="size-4" />} label="Dompet" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Target tabungan</CardTitle>
              <Button asChild variant="ghost" size="sm">
                <Link href="/goals">Lihat</Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {activeGoals.length ? (
                activeGoals.slice(0, 3).map((goal) => (
                  <div key={goal.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate font-medium text-foreground">{goal.name}</span>
                      <span className="tabular text-muted">{goal.progress}%</span>
                    </div>
                    <Progress value={goal.progress} />
                    <div className="flex justify-between text-[10px] text-muted-dim">
                      <span className="tabular">
                        <Money value={goal.saved} />
                      </span>
                      <span className="tabular">{formatIDR(goal.targetAmount)}</span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-muted">Belum ada target tabungan.</p>
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link href="/goals?new=1">Buat target</Link>
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Pengeluaran harian</CardTitle>
            <p className="text-[11px] text-muted">Pola belanja {range.label}</p>
          </CardHeader>
          <CardContent>
            <DailySpendChart data={daily.map((point) => ({ day: point.day, expense: point.expense }))} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Ringkasan cepat</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2">
            <MiniStat label="Rata-rata harian" value={formatIDR(summary.expense / Math.max(daysElapsed, 1))} />
            <MiniStat label="Transaksi" value={`${summary.transactionCount}`} />
            <MiniStat label="Kategori teratas" value={categories[0]?.name ?? "—"} />
            <MiniStat label="Arus kas" value={formatIDR(summary.net)} tone={summary.net >= 0 ? "positive" : "negative"} />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function QuickAction({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-border bg-card-soft py-3 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-accent"
    >
      <span className="text-accent">{icon}</span>
      {label}
    </Link>
  );
}

function MonthSwitcherInline({ range }: { range: string }) {
  const parsed = parseMonthKey(range);
  const prev = shiftMonth(parsed, -1);
  const next = shiftMonth(parsed, 1);
  const isCurrent = next.key > currentMonth().key;
  return (
    <div className="flex items-center gap-0.5 rounded-xl border border-border bg-card p-0.5">
      <Link href={`/dashboard?month=${prev.key}`} className="rounded-lg px-2 py-1.5 text-[11px] text-muted hover:bg-card-soft">
        {prev.short}
      </Link>
      <span className="rounded-lg bg-accent-soft px-2 py-1.5 text-[11px] font-medium capitalize text-accent">{parsed.short}</span>
      <Link
        href={`/dashboard?month=${next.key}`}
        className={`rounded-lg px-2 py-1.5 text-[11px] text-muted hover:bg-card-soft ${isCurrent ? "pointer-events-none opacity-40" : ""}`}
        aria-disabled={isCurrent}
      >
        {next.short}
      </Link>
    </div>
  );
}

