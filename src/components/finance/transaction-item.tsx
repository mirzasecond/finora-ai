import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Paperclip } from "lucide-react";

import { Money } from "@/components/finance/money";
import { Badge } from "@/components/ui/badge";
import { formatDateTimeID } from "@/lib/time";
import type { TransactionRow } from "@/lib/services/transactions";
import { cn } from "@/lib/utils";

export function TransactionItem({
  transaction,
  showDate = true,
  actions,
}: {
  transaction: TransactionRow;
  showDate?: boolean;
  actions?: React.ReactNode;
}) {
  const isIncome = transaction.type === "income";
  const isTransfer = transaction.type === "transfer";
  const Icon = isIncome ? ArrowDownLeft : isTransfer ? ArrowLeftRight : ArrowUpRight;
  const title = transaction.merchant || transaction.description || transaction.category?.name || "Transaksi";
  const subtitleParts = [
    transaction.category?.name,
    isTransfer && transaction.transferWallet ? `→ ${transaction.transferWallet.name}` : transaction.wallet?.name,
  ].filter(Boolean);

  return (
    <div className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-card-soft">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-xl",
          isIncome ? "bg-accent-soft text-accent" : isTransfer ? "bg-info-soft text-info" : "bg-danger-soft text-danger",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-[13px] font-medium text-foreground">{title}</p>
          {transaction.receiptId ? <Paperclip className="size-3 shrink-0 text-muted-dim" aria-label="Ada bukti transaksi" /> : null}
          {transaction.source === "scan" ? <Badge tone="info">AI</Badge> : null}
          {transaction.savingsTransfer ? <Badge tone="success">Tabungan</Badge> : null}
        </div>
        <p className="truncate text-[11px] text-muted">
          {subtitleParts.join(" • ")}
          {showDate ? ` • ${formatDateTimeID(transaction.occurredAt)}` : ""}
        </p>
      </div>

      <div className="flex items-center gap-2">
        <div className="text-right">
          <p
            className={cn(
              "text-[13px] font-semibold tabular",
              isIncome ? "text-accent" : isTransfer ? "text-info" : "text-foreground",
            )}
          >
            {isIncome ? "+" : isTransfer ? "" : "−"}
            <Money value={transaction.amount} />
          </p>
          <p className="text-[10px] uppercase tracking-wide text-muted-dim">
            {isTransfer ? "Transfer" : isIncome ? "Masuk" : "Keluar"}
          </p>
        </div>
        {actions}
      </div>
    </div>
  );
}

export function TransactionItemLink({ transaction }: { transaction: TransactionRow }) {
  return (
    <Link href={`/transactions/${transaction.id}`} className="block">
      <TransactionItem transaction={transaction} />
    </Link>
  );
}
