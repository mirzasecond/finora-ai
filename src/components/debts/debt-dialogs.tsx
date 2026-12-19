"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Banknote, CreditCard, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input, Select, Field } from "@/components/ui/input";
import { formatIDR } from "@/lib/money";

type WalletOption = { id: string; name: string };

export function DebtDialog({ direction, defaultOpen = false, trigger }: { direction: "payable" | "receivable"; defaultOpen?: boolean; trigger?: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ counterparty: "", amount: "", dueDate: "", description: "" });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ direction, ...form, dueDate: form.dueDate || null }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal menyimpan.");
      toast.success("Catatan dibuat");
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm">
            {direction === "payable" ? <CreditCard className="size-4" aria-hidden /> : <Banknote className="size-4" aria-hidden />}
            {direction === "payable" ? "Catat utang" : "Catat piutang"}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="mb-1">{direction === "payable" ? "Utang baru" : "Piutang baru"}</DialogTitle>
        <p className="mb-4 text-xs text-muted">
          {direction === "payable"
            ? "Uang yang kamu pinjam. Pembayaran dapat dicatat sebagai pengeluaran saat dilunasi."
            : "Uang yang dipinjam orang lain kepadamu. Penerimaan dapat dicatat sebagai pemasukan."}
        </p>
        <form onSubmit={submit} className="space-y-4">
          <Field label={direction === "payable" ? "Pemberi pinjaman" : "Peminjam"} htmlFor="counterparty">
            <Input id="counterparty" value={form.counterparty} onChange={(event) => setForm((prev) => ({ ...prev, counterparty: event.target.value }))} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nominal" htmlFor="amount">
              <Input id="amount" inputMode="numeric" value={form.amount} onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))} required />
            </Field>
            <Field label="Jatuh tempo" htmlFor="dueDate">
              <Input id="dueDate" type="date" value={form.dueDate} onChange={(event) => setForm((prev) => ({ ...prev, dueDate: event.target.value }))} />
            </Field>
          </div>
          <Field label="Catatan" htmlFor="description">
            <Input id="description" value={form.description} onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))} placeholder="Opsional" />
          </Field>
          {error ? <p className="text-[11px] text-danger">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit" loading={loading}>Simpan</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentDialog({
  debt,
  wallets,
}: {
  debt: { id: string; counterparty: string; direction: "payable" | "receivable"; remaining: number };
  wallets: WalletOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState(String(debt.remaining));
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const [createTransaction, setCreateTransaction] = useState(true);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/debts/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          debtId: debt.id,
          amount,
          walletId: createTransaction ? walletId : null,
          createTransaction,
          note: null,
        }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal mencatat pembayaran.");
      toast.success("Pembayaran dicatat");
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">Bayar</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="mb-1">Pembayaran {debt.direction === "payable" ? "utang" : "piutang"}</DialogTitle>
        <p className="mb-4 text-xs text-muted">
          {debt.counterparty} — sisa {formatIDR(debt.remaining)}
        </p>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Nominal" htmlFor="payAmount">
            <Input id="payAmount" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} required />
          </Field>
          <Field label="Dompet">
            <Select value={walletId} onChange={(event) => setWalletId(event.target.value)}>
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>{wallet.name}</option>
              ))}
            </Select>
          </Field>
          <label className="flex items-center gap-2 text-[11px] text-muted">
            <input type="checkbox" checked={createTransaction} onChange={(event) => setCreateTransaction(event.target.checked)} className="size-4 accent-emerald-500" />
            Buat transaksi {debt.direction === "payable" ? "pengeluaran" : "pemasukan"} untuk pembayaran ini
          </label>
          {error ? <p className="text-[11px] text-danger">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Batal</Button>
            <Button type="submit" loading={loading}>Catat</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DebtDelete({ id, counterparty }: { id: string; counterparty: string }) {
  const router = useRouter();
  return (
    <Button variant="ghost" size="icon-sm" aria-label={`Hapus ${counterparty}`} onClick={async () => {
      if (!window.confirm(`Hapus catatan ${counterparty}?`)) return;
      const response = await fetch(`/api/debts?id=${id}`, { method: "DELETE" });
      if (!response.ok) { toast.error("Gagal menghapus."); return; }
      toast.success("Catatan dihapus");
      router.refresh();
    }}>
      <Trash2 className="size-4" />
    </Button>
  );
}
