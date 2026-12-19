import Link from "next/link";
import { CreditCard } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { DebtDelete, DebtDialog, PaymentDialog } from "@/components/debts/debt-dialogs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { formatDateID } from "@/lib/time";
import { debtSummary, listDebts } from "@/lib/services/debts";
import { listWalletsForSelect } from "@/lib/services/wallets";

export const metadata = { title: "Utang & Piutang" };
export const dynamic = "force-dynamic";

export default async function DebtsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireOnboardedUser();
  const params = await searchParams;
  const tab = params.tab === "receivable" ? "receivable" : "payable";

  const [debts, summary, wallets] = await Promise.all([
    listDebts(user.id),
    debtSummary(user.id),
    listWalletsForSelect(user.id),
  ]);
  const filtered = debts.filter((debt) => debt.direction === tab);
  const walletOptions = wallets.map((wallet) => ({ id: wallet.id, name: wallet.name }));

  const tabMeta = {
    payable: { label: "Utang", hint: "Yang kamu harus bayar" },
    receivable: { label: "Piutang", hint: "Yang harus dibayar ke kamu" },
  } as const;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Kelola"
        title="Utang & piutang"
        description="Catatan utang/piutang tidak mengubah arus kas sampai pembayaran benar-benar dicatat."
        actions={<DebtDialog direction={tab} />}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total utang" value={formatIDR(summary.totalPayable)} hint={`${summary.payableCount} catatan aktif`} tone="negative" />
        <StatCard label="Total piutang" value={formatIDR(summary.totalReceivable)} hint={`${summary.receivableCount} catatan aktif`} tone="positive" />
        <StatCard label="Selisih" value={formatIDR(summary.totalReceivable - summary.totalPayable)} hint="Piutang − utang" />
      </div>

      <div className="flex gap-1 rounded-xl border border-border bg-card p-1" role="tablist">
        {(Object.keys(tabMeta) as Array<keyof typeof tabMeta>).map((key) => (
          <Link
            key={key}
            href={`/debts?tab=${key}`}
            role="tab"
            aria-selected={tab === key}
            className={`flex-1 rounded-lg px-3 py-2 text-center text-xs font-medium transition-colors ${
              tab === key ? "bg-accent-soft text-accent" : "text-muted hover:text-foreground"
            }`}
          >
            {tabMeta[key].label}
          </Link>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CreditCard}
          title={`Belum ada ${tabMeta[tab].label.toLowerCase()}`}
          description={`${tabMeta[tab].hint}. Tambahkan catatan agar pengingat dan sisa kewajiban terlacak.`}
          action={{ label: `Catat ${tabMeta[tab].label.toLowerCase()}`, href: "/debts" }}
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((debt) => {
            const progress = debt.amount > 0 ? Math.round((debt.paid / debt.amount) * 1000) / 10 : 0;
            return (
              <Card key={debt.id}>
                <CardContent className="space-y-3 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium text-foreground">{debt.counterparty}</p>
                      <p className="text-[11px] text-muted">
                        {formatIDR(debt.amount)}
                        {debt.dueDate ? ` · jatuh tempo ${formatDateID(debt.dueDate)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <Badge
                        tone={
                          debt.status === "settled"
                            ? "success"
                            : debt.status === "overdue"
                              ? "danger"
                              : debt.status === "partial"
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {debt.status === "settled" ? "Lunas" : debt.status === "overdue" ? "Terlambat" : debt.status === "partial" ? "Sebagian" : "Terbuka"}
                      </Badge>
                      <DebtDelete id={debt.id} counterparty={debt.counterparty} />
                    </div>
                  </div>

                  <Progress value={progress} tone={debt.status === "settled" ? "accent" : "accent"} />
                  <div className="flex justify-between text-[11px] text-muted">
                    <span className="tabular">Dibayar {formatIDR(debt.paid)}</span>
                    <span className="tabular">Sisa {formatIDR(debt.remaining)}</span>
                  </div>

                  {debt.description ? <p className="text-[11px] text-muted">{debt.description}</p> : null}

                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-muted-dim">{debt.payments} pembayaran tercatat</span>
                    {debt.remaining > 0 ? (
                      <PaymentDialog
                        debt={{ id: debt.id, counterparty: debt.counterparty, direction: debt.direction, remaining: debt.remaining }}
                        wallets={walletOptions}
                      />
                    ) : (
                      <span className="text-[10px] text-accent">Selesai</span>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardContent className="pt-4 text-[11px] leading-relaxed text-muted">
          <strong className="font-medium text-foreground">Pemisahan dari arus kas:</strong> utang dan piutang adalah komitmen,
          bukan transaksi. Arus kas berubah hanya ketika kamu mencatat pembayaran sebagai transaksi.
        </CardContent>
      </Card>
    </div>
  );
}
