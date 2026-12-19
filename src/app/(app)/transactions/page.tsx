import Link from "next/link";
import { Download, Filter, ScanLine, Search } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { Money } from "@/components/finance/money";
import { TransactionActions } from "@/components/transactions/transaction-actions";
import { TransactionDialog } from "@/components/transactions/transaction-dialog";
import { TransactionItem } from "@/components/finance/transaction-item";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import { requireOnboardedUser } from "@/lib/session";
import { formatDateID, formatDateTimeID } from "@/lib/time";
import { listTransactions, type TransactionRow } from "@/lib/services/transactions";
import { listCategories } from "@/lib/services/categories";
import { listWalletsWithBalance } from "@/lib/services/wallets";
import { getSettings } from "@/lib/services/settings";

export const metadata = { title: "Transaksi" };
export const dynamic = "force-dynamic";

type SearchParams = Promise<{
  q?: string;
  type?: string;
  walletId?: string;
  categoryId?: string;
  from?: string;
  to?: string;
  sort?: string;
  page?: string;
  new?: string;
}>;

export default async function TransactionsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireOnboardedUser();
  const settings = await getSettings(user.id);
  const params = await searchParams;

  const [result, wallets, categories] = await Promise.all([
    listTransactions(
      user.id,
      {
        search: params.q,
        type: params.type === "income" || params.type === "expense" || params.type === "transfer" ? params.type : undefined,
        walletId: params.walletId,
        categoryId: params.categoryId,
        from: params.from,
        to: params.to,
        sort: (params.sort as "date_desc" | undefined) ?? "date_desc",
        page: Number(params.page ?? 1),
        pageSize: 20,
      },
      settings.timezone,
    ),
    listWalletsWithBalance(user.id),
    listCategories(user.id),
  ]);

  const walletOptions = wallets.filter((wallet) => !wallet.isArchived).map((wallet) => ({ id: wallet.id, name: wallet.name }));
  const categoryOptions = categories.map((category) => ({ id: category.id, name: category.name, type: category.type }));

  const exportQuery = new URLSearchParams(
    Object.entries({
      q: params.q,
      type: params.type,
      walletId: params.walletId,
      categoryId: params.categoryId,
      from: params.from,
      to: params.to,
    }).filter(([, value]) => Boolean(value)) as Array<[string, string]>,
  ).toString();

  const pages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const pageLink = (page: number) => {
    const query = new URLSearchParams(exportQuery);
    query.set("page", String(page));
    return `/transactions?${query.toString()}`;
  };

  const totalIncome = result.items.filter((row) => row.type === "income").reduce((acc, row) => acc + Number(row.amount), 0);
  const totalExpense = result.items.filter((row) => row.type === "expense").reduce((acc, row) => acc + Number(row.amount), 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Transaksi"
        eyebrow="Keuangan"
        description={`${result.total} transaksi ditemukan. Filter, ubah, atau ekspor catatan keuanganmu.`}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href={`/api/transactions/export?format=csv${exportQuery ? `&${exportQuery}` : ""}`}>
                <Download className="size-3.5" aria-hidden /> CSV
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href={`/api/transactions/export?format=xlsx${exportQuery ? `&${exportQuery}` : ""}`}>
                <Download className="size-3.5" aria-hidden /> Excel
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link href="/scan">
                <ScanLine className="size-4" aria-hidden /> Pindai
              </Link>
            </Button>
            <TransactionDialog wallets={walletOptions} categories={categoryOptions} defaultOpen={params.new === "1"} />
          </>
        }
      />

      <Card className="p-3">
        <form className="grid gap-2 md:grid-cols-[1.4fr_repeat(4,1fr)_auto]" method="get" action="/transactions">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-dim" aria-hidden />
            <Input name="q" defaultValue={params.q ?? ""} placeholder="Cari merchant, deskripsi, referensi" className="pl-8" />
          </div>
          <Select name="type" defaultValue={params.type ?? ""} aria-label="Jenis transaksi">
            <option value="">Semua jenis</option>
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
            <option value="transfer">Transfer</option>
          </Select>
          <Select name="walletId" defaultValue={params.walletId ?? ""} aria-label="Dompet">
            <option value="">Semua dompet</option>
            {walletOptions.map((wallet) => (
              <option key={wallet.id} value={wallet.id}>
                {wallet.name}
              </option>
            ))}
          </Select>
          <Select name="categoryId" defaultValue={params.categoryId ?? ""} aria-label="Kategori">
            <option value="">Semua kategori</option>
            {categoryOptions.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
          <Select name="sort" defaultValue={params.sort ?? "date_desc"} aria-label="Urutkan">
            <option value="date_desc">Terbaru</option>
            <option value="date_asc">Terlama</option>
            <option value="amount_desc">Nominal terbesar</option>
            <option value="amount_asc">Nominal terkecil</option>
          </Select>
          <Button type="submit" variant="secondary">
            <Filter className="size-4" aria-hidden /> Terapkan
          </Button>
          <div className="flex flex-wrap gap-2 md:col-span-full">
            <Input type="date" name="from" defaultValue={params.from ?? ""} aria-label="Dari tanggal" className="w-full sm:max-w-44" />
            <Input type="date" name="to" defaultValue={params.to ?? ""} aria-label="Sampai tanggal" className="w-full sm:max-w-44" />
            <Button asChild variant="ghost" size="sm">
              <Link href="/transactions">Reset</Link>
            </Button>
          </div>
        </form>
      </Card>

      {result.items.length === 0 ? (
        <EmptyState
          icon={Search}
          title="Tidak ada transaksi"
          description={
            result.total === 0
              ? "Belum ada transaksi yang cocok. Tambah transaksi manual atau pindai struk untuk memulai."
              : "Tidak ada hasil untuk filter ini. Coba ubah kata kunci atau rentang tanggal."
          }
          action={{ label: "Tambah transaksi", href: "/transactions?new=1" }}
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-2 text-[11px] text-muted">
            <Badge tone="success">Masuk {formatIDRInline(totalIncome)}</Badge>
            <Badge tone="danger">Keluar {formatIDRInline(totalExpense)}</Badge>
            <span className="self-center">Menampilkan {result.pageSize} transaksi per halaman</span>
          </div>

          <Card className="hidden overflow-hidden md:block">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-card-soft text-[10px] uppercase tracking-[0.1em] text-muted-dim">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Transaksi</th>
                  <th className="px-4 py-2.5 font-medium">Kategori</th>
                  <th className="px-4 py-2.5 font-medium">Dompet</th>
                  <th className="px-4 py-2.5 font-medium">Tanggal</th>
                  <th className="px-4 py-2.5 text-right font-medium">Nominal</th>
                  <th className="px-4 py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.items.map((transaction) => (
                  <tr key={transaction.id} className="transition-colors hover:bg-card-soft/60">
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{transaction.merchant || transaction.description || "—"}</p>
                      <p className="text-[10px] text-muted">
                        {transaction.type === "transfer" ? "Transfer" : transaction.type === "income" ? "Pemasukan" : "Pengeluaran"}
                        {transaction.receiptId ? " · bukti terlampir" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted">{transaction.category?.name ?? (transaction.type === "transfer" ? "Transfer" : "—")}</td>
                    <td className="px-4 py-3 text-muted">
                      {transaction.wallet?.name ?? "—"}
                      {transaction.transferWallet ? ` → ${transaction.transferWallet.name}` : ""}
                    </td>
                    <td className="px-4 py-3 text-muted">{formatDateTimeID(transaction.occurredAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <span
                        className={
                          transaction.type === "income"
                            ? "font-semibold tabular text-accent"
                            : transaction.type === "transfer"
                              ? "font-semibold tabular text-info"
                              : "font-semibold tabular text-foreground"
                        }
                      >
                        {transaction.type === "income" ? "+" : transaction.type === "expense" ? "−" : ""}
                        <Money value={transaction.amount} />
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <TransactionActions
                        wallets={walletOptions}
                        categories={categoryOptions}
                        initial={toInitial(transaction, settings.timezone)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="divide-y divide-border p-2 md:hidden">
            {result.items.map((transaction) => (
              <TransactionItem key={transaction.id} transaction={transaction} />
            ))}
          </Card>

          {pages > 1 ? (
            <nav className="flex items-center justify-between gap-2 text-[11px] text-muted" aria-label="Paginasi">
              <Link
                href={pageLink(Math.max(1, result.page - 1))}
                className={result.page === 1 ? "pointer-events-none opacity-40" : "hover:text-foreground"}
              >
                ← Sebelumnya
              </Link>
              <span className="tabular">
                Halaman {result.page} dari {pages}
              </span>
              <Link
                href={pageLink(Math.min(pages, result.page + 1))}
                className={result.page === pages ? "pointer-events-none opacity-40" : "hover:text-foreground"}
              >
                Berikutnya →
              </Link>
            </nav>
          ) : null}
        </>
      )}

      <p className="text-[11px] text-muted-dim">
        Menampilkan data {formatDateID(new Date(), "dd MMMM yyyy")} · zona waktu {settings.timezone}. Ekspor mengikuti filter aktif.
      </p>
    </div>
  );
}

function formatIDRInline(value: number) {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(value);
}

function toInitial(transaction: TransactionRow, timezone: string) {
  return {
    id: transaction.id,
    type: transaction.type,
    amount: transaction.amount,
    walletId: transaction.wallet?.id ?? "",
    transferWalletId: transaction.transferWallet?.id ?? null,
    categoryId: transaction.category?.id ?? null,
    merchant: transaction.merchant,
    description: transaction.description,
    paymentMethod: transaction.paymentMethod,
    reference: transaction.reference,
    occurredAtInput: formatInput(transaction.occurredAt, timezone),
  };
}

function formatInput(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

