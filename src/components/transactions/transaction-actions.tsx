"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { TransactionDialog, type TransactionInitial, type TxOption } from "@/components/transactions/transaction-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function TransactionActions({
  initial,
  wallets,
  categories,
}: {
  initial: TransactionInitial;
  wallets: TxOption[];
  categories: TxOption[];
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);

  const remove = async () => {
    if (!window.confirm("Hapus transaksi ini? Saldo akan dihitung ulang tanpa transaksi tersebut.")) return;
    const response = await fetch(`/api/transactions/${initial.id}`, { method: "DELETE" });
    if (!response.ok) {
      const payload = (await response.json()) as { error?: { message: string } };
      toast.error(payload.error?.message ?? "Gagal menghapus transaksi.");
      return;
    }
    toast.success("Transaksi dihapus");
    router.refresh();
  };

  return (
    <div className="flex items-center justify-end">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Aksi transaksi">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="size-3.5" aria-hidden /> Ubah
          </DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={remove}>
            <Trash2 className="size-3.5" aria-hidden /> Hapus
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <TransactionDialog
        wallets={wallets}
        categories={categories}
        initial={initial}
        defaultOpen={editOpen}
        onSaved={() => setEditOpen(false)}
        trigger={<span className="hidden" aria-hidden />}
      />
    </div>
  );
}
