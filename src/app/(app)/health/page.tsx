import Link from "next/link";
import { ArrowRight, HeartPulse, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { ScoreGauge } from "@/components/charts/finance-charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { getFinancialHealth } from "@/lib/services/health";
import { getSettings } from "@/lib/services/settings";

export const metadata = { title: "Kesehatan Finansial" };
export const dynamic = "force-dynamic";

export default async function HealthPage() {
  const user = await requireOnboardedUser();
  const settings = await getSettings(user.id);
  const health = await getFinancialHealth(user.id, settings.timezone);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Inteligensi"
        title="Kesehatan finansial"
        description="Skor transparan 0–100 dari rasio tabungan, rasio pengeluaran, kepatuhan anggaran, stabilitas arus kas, dan dana darurat."
        actions={<Badge tone={health.insufficient ? "neutral" : (health.score ?? 0) >= 70 ? "success" : (health.score ?? 0) >= 55 ? "warning" : "danger"}>{health.grade}</Badge>}
      />

      {health.insufficient ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-warning-soft text-warning">
              <ShieldAlert className="size-5" aria-hidden />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium">Data belum cukup untuk menghitung skor</p>
              <p className="mx-auto max-w-md text-[11px] leading-relaxed text-muted">
                FINORA tidak mengarang skor. Catat pemasukan dan pengeluaran minimal satu bulan penuh, lalu skor akan dihitung
                otomatis.
              </p>
            </div>
            <Button asChild size="sm">
              <Link href="/transactions?new=1">Tambah transaksi</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="panel flex flex-col items-center justify-center gap-2 py-6">
              <ScoreGauge score={health.score} />
              <p className="text-xs font-medium text-foreground">{health.grade}</p>
              <p className="text-[10px] text-muted">Berdasarkan {health.dataMonths} bulan data</p>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Komponen skor</CardTitle>
                <p className="text-[11px] text-muted">Setiap komponen berbobot tetap dan dapat diaudit.</p>
              </CardHeader>
              <CardContent className="space-y-3">
                {health.components.map((component) => (
                  <div key={component.key} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-foreground">{component.label}</span>
                      <span className="tabular text-muted">
                        {component.score.toFixed(1)} / {component.weight}
                      </span>
                    </div>
                    <Progress value={(component.score / component.weight) * 100} tone={component.score / component.weight >= 0.7 ? "accent" : component.score / component.weight >= 0.4 ? "warning" : "danger"} />
                    <p className="text-[10px] leading-relaxed text-muted-dim">{component.detail}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <ShieldCheck className="size-4 text-accent" aria-hidden /> Kekuatan
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {health.strengths.length ? (
                  health.strengths.map((item) => (
                    <p key={item} className="text-[11px] leading-relaxed text-muted">• {item}</p>
                  ))
                ) : (
                  <p className="text-[11px] text-muted">Belum ada kekuatan yang menonjol.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <ShieldAlert className="size-4 text-warning" aria-hidden /> Perlu perhatian
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {health.weaknesses.length ? (
                  health.weaknesses.map((item) => (
                    <p key={item} className="text-[11px] leading-relaxed text-muted">• {item}</p>
                  ))
                ) : (
                  <p className="text-[11px] text-muted">Tidak ada kelemahan signifikan.</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <Sparkles className="size-4 text-accent" aria-hidden /> Rekomendasi
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {health.recommendations.map((item) => (
                  <p key={item} className="text-[11px] leading-relaxed text-muted">• {item}</p>
                ))}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5">
                <HeartPulse className="size-4 text-accent" aria-hidden /> Metrik pendukung
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {[
                ["Rasio tabungan", `${health.metrics.savingsRate}%`],
                ["Rasio pengeluaran", `${health.metrics.expenseRatio}%`],
                ["Kepatuhan anggaran", `${health.metrics.budgetAdherence}%`],
                ["Stabilitas arus kas", `${health.metrics.cashFlowStability}%`],
                ["Dana darurat", `${health.metrics.emergencyMonths} bulan`],
                ["Rata-rata pengeluaran", formatIDR(health.metrics.avgMonthlyExpense)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl border border-border bg-card-soft px-3 py-2.5">
                  <p className="text-[10px] uppercase tracking-[0.1em] text-muted-dim">{label}</p>
                  <p className="mt-0.5 text-sm font-semibold tabular text-foreground">{value}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardContent className="flex flex-col gap-2 pt-4 text-[11px] text-muted sm:flex-row sm:items-center sm:justify-between">
          <span>Skor diperbarui otomatis saat ada transaksi baru. Tidak ada nilai yang disimpan permanen selain hasil hitung.</span>
          <Link href="/reports" className="inline-flex items-center gap-1 text-accent hover:underline">
            Lihat laporan <ArrowRight className="size-3" aria-hidden />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
