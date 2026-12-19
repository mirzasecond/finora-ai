import { Repeat2 } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { RecurringActions, RecurringDialog } from "@/components/recurring/recurring-dialogs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { formatDateID } from "@/lib/time";
import { listCategories } from "@/lib/services/categories";
import { listRecurring, upcomingBills } from "@/lib/services/recurring";
import { listWalletsForSelect } from "@/lib/services/wallets";

export const metadata = { title: "Tagihan Berulang" };
export const dynamic = "force-dynamic";

const FREQ_LABEL: Record<string, string> = { daily: "harian", weekly: "mingguan", monthly: "bulanan", yearly: "tahunan" };

export default async function RecurringPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const user = await requireOnboardedUser();
  const params = await searchParams;
  const [rules, wallets, categories, bills] = await Promise.all([
    listRecurring(user.id),
    listWalletsForSelect(user.id),
    listCategories(user.id),
    upcomingBills(user.id, 30),
  ]);

  const monthlyTotal = rules
    .filter((rule) => rule.isActive && rule.type === "expense")
    .reduce((acc, rule) => {
      const multiplier = rule.frequency === "daily" ? 30 : rule.frequency === "weekly" ? 4 : rule.frequency === "yearly" ? 1 / 12 : 1;
      return acc + rule.amount * multiplier / rule.intervalCount;
    }, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Kelola"
        title="Tagihan berulang"
        description="Atur langganan dan tagihan rutin. Transaksi hanya dibuat sesuai aturan yang kamu tentukan, dengan pencegahan duplikat per periode."
        actions={
          <RecurringDialog
            wallets={wallets.map((wallet) => ({ id: wallet.id, name: wallet.name }))}
            categories={categories.map((category) => ({ id: category.id, name: category.name, type: category.type }))}
            defaultOpen={params.new === "1"}
          />
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Tagihan aktif" value={`${rules.filter((rule) => rule.isActive).length}`} hint={`${rules.length} aturan total`} icon={<Repeat2 className="size-4" aria-hidden />} />
        <StatCard label="Estimasi per bulan" value={formatIDR(monthlyTotal)} hint="Dari aturan pengeluaran aktif" />
        <StatCard label="Jatuh tempo 30 hari" value={`${bills.length}`} hint={bills.length ? `${bills[0].name} · ${formatDateID(bills[0].nextDueDate)}` : "Tidak ada"} tone={bills.length ? "warning" : undefined} />
      </div>

      {rules.length === 0 ? (
        <EmptyState
          icon={Repeat2}
          title="Belum ada tagihan berulang"
          description="Tambahkan langganan seperti Netflix, Spotify, atau tagihan listrik agar tidak terlewat."
          action={{ label: "Tambah tagihan", href: "/recurring?new=1" }}
        />
      ) : (
        <div className="grid gap-3">
          {rules.map((rule) => (
            <Card key={rule.id}>
              <CardHeader className="flex-row items-start justify-between gap-2 pb-2">
                <div className="space-y-0.5">
                  <CardTitle className="flex items-center gap-2">
                    {rule.name}
                    <Badge tone={rule.isActive ? "success" : "outline"}>{rule.isActive ? "Aktif" : "Nonaktif"}</Badge>
                    {rule.autoGenerate ? <Badge tone="info">Otomatis</Badge> : null}
                  </CardTitle>
                  <p className="text-[11px] text-muted">
                    {formatIDR(rule.amount)} · {rule.frequency === "monthly" || rule.frequency === "yearly" ? "setiap" : "tiap"}{" "}
                    {rule.intervalCount > 1 ? `${rule.intervalCount} ` : ""}
                    {FREQ_LABEL[rule.frequency]} · {rule.walletName}
                    {rule.categoryName ? ` · ${rule.categoryName}` : ""}
                  </p>
                </div>
                <RecurringActions rule={{ id: rule.id, name: rule.name, isActive: rule.isActive, nextDueDate: rule.nextDueDate }} />
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 pt-0 text-[11px]">
                <span className="text-muted">
                  Jatuh tempo berikutnya <span className="text-foreground">{formatDateID(rule.nextDueDate)}</span>
                  {rule.daysUntilDue < 0 ? " (terlewat)" : rule.daysUntilDue === 0 ? " (hari ini)" : ` (${rule.daysUntilDue} hari lagi)`}
                </span>
                {rule.type === "expense" ? (
                  <Badge tone={rule.daysUntilDue <= rule.reminderDays ? "warning" : "neutral"}>Pengingat {rule.reminderDays} hari</Badge>
                ) : (
                  <Badge tone="success">Pemasukan</Badge>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <CardContent className="pt-4 text-[11px] leading-relaxed text-muted">
          <strong className="font-medium text-foreground">Pencegahan duplikat:</strong> setiap transaksi hasil aturan berulang
          menyimpan kombinasi (aturan + periode) yang unik di database, sehingga menjalankan penagihan dua kali tidak akan
          menggandakan transaksi.
        </CardContent>
      </Card>
    </div>
  );
}
