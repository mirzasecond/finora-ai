"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, Input, Select } from "@/components/ui/input";

export type BudgetCategory = { id: string; name: string };

export function BudgetDialog({
  categories,
  month,
  defaultOpen = false,
  trigger,
}: {
  categories: BudgetCategory[];
  month: string;
  defaultOpen?: boolean;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [amount, setAmount] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch("/api/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId, amount, periodMonth: month }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal membuat anggaran.");
      toast.success("Anggaran dibuat");
      setOpen(false);
      setAmount("");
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
          <Button size="sm" disabled={categories.length === 0}>
            <Plus className="size-4" aria-hidden /> Anggaran
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Buat anggaran kategori</DialogTitle>
          <DialogDescription>Anggaran berlaku untuk satu bulan. Progres diperbarui otomatis dari transaksi.</DialogDescription>
        </DialogHeader>
        {categories.length === 0 ? (
          <p className="text-xs text-muted">Semua kategori pengeluaran sudah memiliki anggaran bulan ini.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Kategori" htmlFor="categoryId">
              <Select id="categoryId" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Batas anggaran (IDR)" htmlFor="amount">
              <Input id="amount" inputMode="numeric" placeholder="1.000.000" value={amount} onChange={(event) => setAmount(event.target.value)} required />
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
        )}
      </DialogContent>
    </Dialog>
  );
}

export function BudgetActions({ budget }: { budget: { id: string; categoryName: string; amount: number } }) {
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [amount, setAmount] = useState(String(budget.amount));
  const [loading, setLoading] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const response = await fetch("/api/budgets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: budget.id, amount }),
    });
    setLoading(false);
    if (!response.ok) {
      const payload = (await response.json()) as { error?: { message: string } };
      toast.error(payload.error?.message ?? "Gagal memperbarui anggaran.");
      return;
    }
    toast.success("Anggaran diperbarui");
    setEditOpen(false);
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(`Hapus anggaran ${budget.categoryName}?`)) return;
    const response = await fetch(`/api/budgets?id=${budget.id}`, { method: "DELETE" });
    if (!response.ok) {
      toast.error("Gagal menghapus anggaran.");
      return;
    }
    toast.success("Anggaran dihapus");
    router.refresh();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Aksi anggaran">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="size-3.5" aria-hidden /> Ubah nominal
          </DropdownMenuItem>
          <DropdownMenuItem destructive onSelect={remove}>
            <Trash2 className="size-3.5" aria-hidden /> Hapus
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ubah anggaran {budget.categoryName}</DialogTitle>
            <DialogDescription>Perubahan berlaku untuk bulan ini.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <Field label="Batas anggaran (IDR)" htmlFor="editBudgetAmount">
              <Input id="editBudgetAmount" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setEditOpen(false)}>
                Batal
              </Button>
              <Button type="submit" loading={loading}>
                Simpan
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

