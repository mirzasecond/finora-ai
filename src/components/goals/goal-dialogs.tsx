"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MoreHorizontal, Pencil, Plus, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { formatIDR } from "@/lib/money";

export type GoalInitial = {
  id: string;
  name: string;
  targetAmount: number;
  targetDate: string | null;
  description: string | null;
  color: string;
};

const COLORS = ["#10b981", "#0ea5e9", "#6366f1", "#f59e0b", "#ec4899", "#f97316"];

export function GoalDialog({ initial, defaultOpen = false, trigger }: { initial?: GoalInitial; defaultOpen?: boolean; trigger?: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    targetAmount: initial ? String(initial.targetAmount) : "",
    targetDate: initial?.targetDate ?? "",
    description: initial?.description ?? "",
    color: initial?.color ?? COLORS[0],
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/goals", {
        method: initial ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(initial ? { id: initial.id } : {}),
          name: form.name,
          targetAmount: form.targetAmount,
          targetDate: form.targetDate || null,
          description: form.description || null,
          color: form.color,
        }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal menyimpan target.");
      toast.success(initial ? "Target diperbarui" : "Target dibuat");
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
            <Plus className="size-4" aria-hidden /> Target
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? "Ubah target tabungan" : "Buat target tabungan"}</DialogTitle>
          <DialogDescription>Kontribusi dicatat sebagai transfer ke dompet Tabungan, bukan pengeluaran.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Nama target" htmlFor="goalName">
            <Input id="goalName" value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} placeholder="Dana darurat" required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nominal target (IDR)" htmlFor="targetAmount">
              <Input
                id="targetAmount"
                inputMode="numeric"
                value={form.targetAmount}
                onChange={(event) => setForm((prev) => ({ ...prev, targetAmount: event.target.value }))}
                placeholder="10.000.000"
                required
              />
            </Field>
            <Field label="Tanggal target" htmlFor="targetDate" hint="Opsional — untuk menghitung kebutuhan bulanan.">
              <Input id="targetDate" type="date" value={form.targetDate} onChange={(event) => setForm((prev) => ({ ...prev, targetDate: event.target.value }))} />
            </Field>
          </div>
          <Field label="Deskripsi" htmlFor="goalDescription">
            <Textarea
              id="goalDescription"
              rows={2}
              value={form.description ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              placeholder="Opsional"
            />
          </Field>
          <Field label="Warna">
            <div className="flex gap-1.5">
              {COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`Warna ${color}`}
                  onClick={() => setForm((prev) => ({ ...prev, color }))}
                  className="size-7 rounded-lg border transition-transform data-[active=true]:scale-110"
                  data-active={form.color === color}
                  style={{ background: color, borderColor: form.color === color ? "var(--fg)" : "transparent" }}
                />
              ))}
            </div>
          </Field>
          {error ? <p className="text-[11px] text-danger">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={loading}>
              Simpan
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ContributionDialog({
  goal,
  wallets,
  defaultOpen = false,
  trigger,
}: {
  goal: { id: string; name: string; remaining: number };
  wallets: Array<{ id: string; name: string }>;
  defaultOpen?: boolean;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const [note, setNote] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/goals/contributions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goalId: goal.id, amount, walletId, note: note || null }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal menambah dana.");
      toast.success(`Dana ${goal.name} ditambahkan`);
      setOpen(false);
      setAmount("");
      setNote("");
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
          <Button size="sm" variant="outline" disabled={wallets.length === 0}>
            <Plus className="size-3.5" aria-hidden /> Dana
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tambah dana — {goal.name}</DialogTitle>
          <DialogDescription>
            Sisa target {formatIDR(goal.remaining)}. Dana dipindahkan dari dompet pilihan ke dompet Tabungan.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Nominal (IDR)" htmlFor="contributionAmount">
            <Input id="contributionAmount" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} required placeholder="500.000" />
          </Field>
          <Field label="Dari dompet" htmlFor="contributionWallet">
            <Select id="contributionWallet" value={walletId} onChange={(event) => setWalletId(event.target.value)}>
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {wallet.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Catatan" htmlFor="contributionNote">
            <Input id="contributionNote" value={note} onChange={(event) => setNote(event.target.value)} placeholder="Opsional" />
          </Field>
          {error ? <p className="text-[11px] text-danger">{error}</p> : null}
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1 text-[10px] text-muted">
              <Wallet className="size-3" aria-hidden /> Bukan pengeluaran — saldo total tetap.
            </span>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Batal
              </Button>
              <Button type="submit" loading={loading}>
                Simpan
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GoalActions({ goal }: { goal: GoalInitial }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);

  const remove = async () => {
    if (!window.confirm(`Hapus target "${goal.name}"? Riwayat kontribusi tetap tercatat sebagai transfer.`)) return;
    const response = await fetch(`/api/goals?id=${goal.id}`, { method: "DELETE" });
    if (!response.ok) {
      toast.error("Gagal menghapus target.");
      return;
    }
    toast.success("Target dihapus");
    router.refresh();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Aksi target">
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
      <GoalDialog initial={goal} defaultOpen={editOpen} trigger={<span className="hidden" aria-hidden />} />
    </>
  );
}
