import Link from "next/link";
import { ArrowLeftRight, Banknote, Landmark, PiggyBank, Smartphone, TrendingUp, Wallet as WalletIcon } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { StatCard } from "@/components/app/stat-card";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";
import { WalletActions } from "@/components/wallets/wallet-actions";
import { WalletDialog } from "@/components/wallets/wallet-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOnboardedUser } from "@/lib/session";
import { formatIDR } from "@/lib/money";
import { listCategories } from "@/lib/services/categories";
import { getSettings } from "@/lib/services/settings";
import { listWalletsWithBalance } from "@/lib/services/wallets";

export const metadata = { title: "Dompet" };
export const dynamic = "force-dynamic";

const ICON_MAP = {
  wallet: WalletIcon,
  landmark: Landmark,
  smartphone: Smartphone,
  "piggy-bank": PiggyBank,
  "credit-card": Banknote,
  "trending-up": TrendingUp,
} as const;

const TYPE_LABEL: Record<string, string> = {
  cash: "Tunai",
  bank: "Bank",
  ewallet: "E-Wallet",
  savings: "Tabungan",
  credit: "Kartu Kredit",
  investment: "Investasi",
  other: "Lainnya",
};

export default async function WalletsPage() {
  const user = await requireOnboardedUser();
  await getSettings(user.id);
  const [wallets, categories] = await Promise.all([listWalletsWithBalance(user.id), listCategories(user.id)]);

  const active = wallets.filter((wallet) => !wallet.isArchived);
  const archived = wallets.filter((wallet) => wallet.isArchived);
  const total = active.reduce((acc, wallet) => acc + wallet.balance, 0);
  const walletOptions = active.map((wallet) => ({ id: wallet.id, name: wallet.name }));
  const categoryOptions = categories.map((category) => ({ id: category.id, name: category.name, type: category.type }));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Keuangan"
        title="Dompet"
        description="Saldo dihitung dari saldo awal ditambah seluruh transaksi — transfer tidak dihitung sebagai pemasukan atau pengeluaran."
        actions={
          <>
            <TransactionDialog
              wallets={walletOptions}
              categories={categoryOptions}
              defaultType="transfer"
              trigger={
                <Button variant="outline" size="sm" disabled={walletOptions.length < 2}>
                  <ArrowLeftRight className="size-4" aria-hidden /> Transfer
                </Button>
              }
            />
            <WalletDialog />
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Total saldo aktif" value={formatIDR(total)} hint={`${active.length} dompet aktif`} icon={<WalletIcon className="size-4" aria-hidden />} />
        <StatCard label="Dompet terarsip" value={`${archived.length}`} hint="Tidak memengaruhi total saldo" />
        <StatCard
          label="Dompet terbesar"
          value={active.length ? formatIDR(Math.max(...active.map((wallet) => wallet.balance))) : formatIDR(0)}
          hint={active.length ? active.slice().sort((a, b) => b.balance - a.balance)[0].name : "Belum ada dompet"}
        />
      </div>

      {wallets.length === 0 ? (
        <EmptyState
          icon={WalletIcon}
          title="Belum ada dompet"
          description="Buat dompet pertama (tunai, bank, atau e-wallet) dan masukkan saldo awal untuk mulai menghitung."
          action={{ label: "Buat dompet", href: "/wallets?new=1" }}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {wallets.map((wallet) => {
            const Icon = ICON_MAP[(wallet.icon as keyof typeof ICON_MAP) ?? "wallet"] ?? WalletIcon;
            return (
              <Card key={wallet.id} className={wallet.isArchived ? "opacity-70" : undefined}>
                <CardHeader className="flex-row items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex size-9 items-center justify-center rounded-xl"
                      style={{ background: `${wallet.color}1f`, color: wallet.color }}
                    >
                      <Icon className="size-4" aria-hidden />
                    </span>
                    <div>
                      <CardTitle>{wallet.name}</CardTitle>
                      <p className="text-[11px] text-muted">
                        {TYPE_LABEL[wallet.type] ?? wallet.type}
                        {wallet.provider ? ` · ${wallet.provider}` : ""}
                      </p>
                    </div>
                  </div>
                  <WalletActions
                    wallet={{
                      id: wallet.id,
                      name: wallet.name,
                      type: wallet.type,
                      provider: wallet.provider,
                      openingBalance: wallet.openingBalance,
                      color: wallet.color,
                      icon: wallet.icon,
                      notes: wallet.notes,
                      isArchived: wallet.isArchived,
                      transactionCount: wallet.transactionCount,
                    }}
                  />
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.12em] text-muted-dim">Saldo berjalan</p>
                    <p className={`text-lg font-semibold tabular ${wallet.balance < 0 ? "text-danger" : "text-foreground"}`}>
                      {formatIDR(wallet.balance)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span>Saldo awal {formatIDR(wallet.openingBalance)}</span>
                    <Badge tone={wallet.isArchived ? "outline" : "neutral"}>{wallet.transactionCount} transaksi</Badge>
                  </div>
                  <div className="flex gap-2">
                    <Button asChild variant="outline" size="sm" className="flex-1">
                      <Link href={`/transactions?walletId=${wallet.id}`}>Riwayat</Link>
                    </Button>
                    <TransactionDialog
                      wallets={walletOptions}
                      categories={categoryOptions}
                      defaultType="expense"
                      trigger={
                        <Button variant="ghost" size="sm" className="flex-1">
                          Catat
                        </Button>
                      }
                    />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Card>
        <CardContent className="pt-4 text-[11px] leading-relaxed text-muted">
          <strong className="font-medium text-foreground">Bagaimana saldo dihitung?</strong> Saldo = saldo awal + pemasukan −
          pengeluaran − transfer keluar + transfer masuk. Transfer antar dompet tidak pernah masuk laporan pemasukan/pengeluaran,
          sehingga laporan bulanan tetap akurat.
        </CardContent>
      </Card>

      <WalletDialog defaultOpen={false} trigger={<span className="hidden" aria-hidden />} />
    </div>
  );
}
