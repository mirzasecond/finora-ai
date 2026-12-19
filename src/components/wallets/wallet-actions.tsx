"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { WalletDialog, type WalletInitial } from "@/components/wallets/wallet-dialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export function WalletActions({ wallet }: { wallet: WalletInitial & { isArchived: boolean; transactionCount: number } }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);

  const remove = async () => {
    if (!window.confirm(`Hapus dompet "${wallet.name}"?`)) return;
    const response = await fetch(`/api/wallets/${wallet.id}`, { method: "DELETE" });
    const payload = (await response.json()) as { error?: { message: string } };
    if (!response.ok) {
      toast.error(payload.error?.message ?? "Gagal menghapus dompet.");
      return;
    }
    toast.success("Dompet dihapus");
    router.refresh();
  };

  const archive = async () => {
    const response = await fetch(`/api/wallets/${wallet.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: !wallet.isArchived }),
    });
    if (!response.ok) {
      const payload = (await response.json()) as { error?: { message: string } };
      toast.error(payload.error?.message ?? "Gagal memperbarui dompet.");
      return;
    }
    toast.success(wallet.isArchived ? "Dompet diaktifkan" : "Dompet diarsipkan");
    router.refresh();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Aksi dompet">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="size-3.5" aria-hidden /> Ubah
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={archive}>
            <Archive className="size-3.5" aria-hidden /> {wallet.isArchived ? "Aktifkan" : "Arsipkan"}
          </DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={remove}>
            <Trash2 className="size-3.5" aria-hidden /> Hapus
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <WalletDialog initial={wallet} defaultOpen={editOpen} trigger={<span className="hidden" aria-hidden />} />
    </>
  );
}
