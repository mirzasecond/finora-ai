"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, MoreHorizontal, Pause, Play, Plus, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, Input, Select } from "@/components/ui/input";

type Option = { id: string; name: string; type?: string };

export function RecurringDialog({ wallets, categories, defaultOpen = false, trigger }: { wallets: Option[]; categories: Option[]; defaultOpen?: boolean; trigger?: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    type: "expense",
    amount: "",
    walletId: wallets[0]?.id ?? "",
    categoryId: "",
    frequency: "monthly",
    intervalCount: "1",
    nextDueDate: new Date().toISOString().slice(0, 10),
    autoGenerate: false,
    reminderDays: "3",
  });

  const filteredCategories = categories.filter((category) => !category.type || category.type === form.type);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/recurring", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, categoryId: form.categoryId || null }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal menyimpan tagihan.");
      toast.success("Tagihan berulang dibuat");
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
            <Plus className="size-4" aria-hidden /> Tagihan
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Tagihan berulang</DialogTitle>
          <DialogDescription>
            Tagihan tidak pernah dibuat otomatis kecuali kamu mengaktifkan “Buat otomatis” — dan tetap hanya sesuai jadwal ini.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Nama tagihan" htmlFor="name">
            <Input id="name" value={form.name} onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))} placeholder="Netflix, listrik, internet" required />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jenis" htmlFor="type">
              <Select id="type" value={form.type} onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}>
                <option value="expense">Pengeluaran</option>
                <option value="income">Pemasukan</option>
              </Select>
            </Field>
            <Field label="Nominal (IDR)" htmlFor="amount">
              <Input id="amount" inputMode="numeric" value={form.amount} onChange={(event) => setForm((prev) => ({ ...prev, amount: event.target.value }))} required placeholder="150.000" />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Dompet" htmlFor="walletId">
              <Select id="walletId" value={form.walletId} onChange={(event) => setForm((prev) => ({ ...prev, walletId: event.target.value }))}>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kategori" htmlFor="categoryId">
              <Select id="categoryId" value={form.categoryId} onChange={(event) => setForm((prev) => ({ ...prev, categoryId: event.target.value }))}>
                <option value="">Tanpa kategori</option>
                {filteredCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Frekuensi" htmlFor="frequency">
              <Select id="frequency" value={form.frequency} onChange={(event) => setForm((prev) => ({ ...prev, frequency: event.target.value }))}>
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
                <option value="yearly">Tahunan</option>
                <option value="daily">Harian</option>
              </Select>
            </Field>
            <Field label="Setiap" htmlFor="intervalCount">
              <Input id="intervalCount" type="number" min={1} max={24} value={form.intervalCount} onChange={(event) => setForm((prev) => ({ ...prev, intervalCount: event.target.value }))} />
            </Field>
            <Field label="Jatuh tempo berikutnya" htmlFor="nextDueDate">
              <Input id="nextDueDate" type="date" value={form.nextDueDate} onChange={(event) => setForm((prev) => ({ ...prev, nextDueDate: event.target.value }))} />
            </Field>
          </div>
          <Field label="Pengingat (hari sebelum jatuh tempo)" htmlFor="reminderDays">
            <Input id="reminderDays" type="number" min={0} max={30} value={form.reminderDays} onChange={(event) => setForm((prev) => ({ ...prev, reminderDays: event.target.value }))} />
          </Field>
          <label className="flex items-start gap-2 rounded-xl border border-border bg-card-soft p-3 text-[11px] text-muted">
            <input
              type="checkbox"
              checked={form.autoGenerate}
              onChange={(event) => setForm((prev) => ({ ...prev, autoGenerate: event.target.checked }))}
              className="mt-0.5 size-4 accent-emerald-500"
            />
            <span>
              <span className="block font-medium text-foreground">Buat transaksi otomatis</span>
              Transaksi dibuat saat jatuh tempo ketika kamu membuka aplikasi. Tanpa ini, kamu mencatat manual lewat tombol
              “Catat sekarang”.
            </span>
          </label>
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

export function RecurringActions({ rule }: { rule: { id: string; name: string; isActive: boolean; nextDueDate: string } }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const toggle = async () => {
    setLoading(true);
    const response = await fetch("/api/recurring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, isActive: !rule.isActive }),
    });
    setLoading(false);
    if (!response.ok) {
      toast.error("Gagal memperbarui tagihan.");
      return;
    }
    toast.success(rule.isActive ? "Tagihan dinonaktifkan" : "Tagihan diaktifkan");
    router.refresh();
  };

  const generate = async () => {
    if (!window.confirm(`Catat transaksi untuk ${rule.name} sesuai jadwal?`)) return;
    setLoading(true);
    const response = await fetch("/api/recurring", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id }),
    });
    setLoading(false);
    const payload = (await response.json()) as { data?: { created: string[] }; error?: { message: string } };
    if (!response.ok) {
      toast.error(payload.error?.message ?? "Gagal membuat transaksi.");
      return;
    }
    const created = payload.data?.created.length ?? 0;
    toast.success(created > 0 ? `${created} transaksi dibuat` : "Belum ada jadwal yang jatuh tempo");
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(`Hapus aturan ${rule.name}? Transaksi yang sudah tercatat tidak dihapus.`)) return;
    const response = await fetch(`/api/recurring?id=${rule.id}`, { method: "DELETE" });
    if (!response.ok) {
      toast.error("Gagal menghapus tagihan.");
      return;
    }
    toast.success("Tagihan dihapus");
    router.refresh();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label="Aksi tagihan" disabled={loading}>
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={generate}>
          <Zap className="size-3.5" aria-hidden /> Catat sekarang
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={toggle}>
          {rule.isActive ? <Pause className="size-3.5" aria-hidden /> : <Play className="size-3.5" aria-hidden />}
          {rule.isActive ? "Nonaktifkan" : "Aktifkan"}
        </DropdownMenuItem>
        <DropdownMenuItem destructive onSelect={remove}>
          <Trash2 className="size-3.5" aria-hidden /> Hapus
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MarkSchedulePaid({ ruleId }: { ruleId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      loading={loading}
      onClick={async () => {
        setLoading(true);
        const response = await fetch("/api/recurring", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: ruleId }),
        });
        setLoading(false);
        if (!response.ok) {
          toast.error("Gagal mencatat transaksi.");
          return;
        }
        toast.success("Transaksi dicatat");
        router.refresh();
      }}
    >
      <CheckCircle2 className="size-3.5" aria-hidden /> Catat
    </Button>
  );
}
