import { CalendarClock, Target, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { StatCard, MiniStat } from "@/components/app/stat-card";
import { ContributionDialog, GoalActions, GoalDialog } from "@/components/goals/goal-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { formatDateID } from "@/lib/time";
import { listGoals } from "@/lib/services/goals";
import { listWalletsForSelect } from "@/lib/services/wallets";

export const metadata = { title: "Target Tabungan" };
export const dynamic = "force-dynamic";

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const user = await requireOnboardedUser();
  const params = await searchParams;
  const [goals, wallets] = await Promise.all([listGoals(user.id), listWalletsForSelect(user.id)]);
  const walletOptions = wallets.filter((wallet) => wallet.name !== "Tabungan").map((wallet) => ({ id: wallet.id, name: wallet.name }));

  const totalTarget = goals.reduce((acc, goal) => acc + goal.targetAmount, 0);
  const totalSaved = goals.reduce((acc, goal) => acc + goal.saved, 0);
  const achieved = goals.filter((goal) => goal.status === "achieved").length;
  const overall = totalTarget > 0 ? Math.round((totalSaved / totalTarget) * 1000) / 10 : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Keuangan"
        title="Target Tabungan"
        description="Kontribusi dipindahkan ke dompet Tabungan sebagai transfer internal — bukan pengeluaran, sehingga arus kas dan laporan tetap akurat."
        actions={<GoalDialog defaultOpen={params.new === "1"} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total target" value={formatIDR(totalTarget)} hint={`${goals.length} target aktif`} icon={<Target className="size-4" aria-hidden />} />
        <StatCard label="Terkumpul" value={formatIDR(totalSaved)} hint={`${overall}% dari total target`} tone="positive" />
        <StatCard label="Tercapai" value={`${achieved}`} hint="Target selesai" icon={<TrendingUp className="size-4" aria-hidden />} />
        <StatCard label="Sisa" value={formatIDR(Math.max(totalTarget - totalSaved, 0))} hint="Untuk semua target" />
      </div>

      {goals.length === 0 ? (
        <EmptyState
          icon={Target}
          title="Belum ada target tabungan"
          description="Buat target seperti dana darurat, laptop, atau liburan. FINORA menghitung kebutuhan tabungan per hari, minggu, dan bulan."
          action={{ label: "Buat target", href: "/goals?new=1" }}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {goals.map((goal) => (
            <Card key={goal.id}>
              <CardHeader className="flex-row items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-9 items-center justify-center rounded-xl" style={{ background: `${goal.color}1f`, color: goal.color }}>
                    <Target className="size-4" aria-hidden />
                  </span>
                  <div>
                    <CardTitle>{goal.name}</CardTitle>
                    <p className="text-[11px] text-muted">
                      {goal.targetDate ? `Target ${formatDateID(goal.targetDate)}` : "Tanpa tanggal target"}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Badge tone={goal.status === "achieved" ? "success" : goal.isOverdue ? "danger" : "neutral"}>
                    {goal.status === "achieved" ? "Tercapai" : goal.isOverdue ? "Terlambat" : `${goal.progress}%`}
                  </Badge>
                  <GoalActions
                    goal={{
                      id: goal.id,
                      name: goal.name,
                      targetAmount: goal.targetAmount,
                      targetDate: goal.targetDate,
                      description: goal.description,
                      color: goal.color,
                    }}
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Progress value={goal.progress} tone={goal.status === "achieved" ? "accent" : "accent"} />
                <div className="flex justify-between text-[11px] text-muted">
                  <span className="tabular">{formatIDR(goal.saved)} terkumpul</span>
                  <span className="tabular">target {formatIDR(goal.targetAmount)}</span>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <MiniStat label="Harian" value={goal.requiredPerDay ? formatIDR(goal.requiredPerDay) : "—"} />
                  <MiniStat label="Mingguan" value={goal.requiredPerWeek ? formatIDR(goal.requiredPerWeek) : "—"} />
                  <MiniStat label="Bulanan" value={goal.requiredPerMonth ? formatIDR(goal.requiredPerMonth) : "—"} />
                </div>

                {goal.estimatedCompletion ? (
                  <p className="flex items-center gap-1.5 text-[11px] text-muted">
                    <CalendarClock className="size-3.5" aria-hidden /> Estimasi selesai {formatDateID(goal.estimatedCompletion)}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-dim">Estimasi selesai muncul setelah ada riwayat kontribusi.</p>
                )}

                <div className="flex gap-2">
                  <ContributionDialog
                    goal={{ id: goal.id, name: goal.name, remaining: goal.remaining }}
                    wallets={walletOptions}
                    trigger={
                      <Button size="sm" variant="outline" className="flex-1" disabled={walletOptions.length === 0 || goal.remaining <= 0}>
                        Tambah dana
                      </Button>
                    }
                  />
                  {goal.remaining <= 0 ? <Badge tone="success">Target penuh</Badge> : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="pt-4 text-[11px] leading-relaxed text-muted">
          <strong className="font-medium text-foreground">Catatan akuntansi:</strong> setiap kontribusi membuat transaksi
          <em> transfer</em> dari dompet sumber ke dompet &quot;Tabungan&quot;. Karena itu saldo sumber berkurang, dana darurat tetap
          terhitung sebagai aset, dan laporan pemasukan/pengeluaran tidak terdistorsi.
        </CardContent>
      </Card>
    </div>
  );
}
