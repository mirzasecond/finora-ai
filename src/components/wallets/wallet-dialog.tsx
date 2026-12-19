"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const TYPES = [
  { value: "cash", label: "Tunai" },
  { value: "bank", label: "Bank" },
  { value: "ewallet", label: "E-Wallet" },
  { value: "savings", label: "Tabungan" },
  { value: "credit", label: "Kartu Kredit" },
  { value: "investment", label: "Investasi" },
  { value: "other", label: "Lainnya" },
];

const COLORS = ["#10b981", "#0ea5e9", "#6366f1", "#f59e0b", "#ec4899", "#f97316", "#14b8a6", "#64748b"];
const ICONS = ["wallet", "landmark", "smartphone", "piggy-bank", "credit-card", "trending-up"];

export type WalletInitial = {
  id: string;
  name: string;
  type: string;
  provider: string | null;
  openingBalance: string;
  color: string;
  icon: string;
  notes: string | null;
};

export function WalletDialog({
  initial,
  defaultOpen = false,
  trigger,
}: {
  initial?: WalletInitial;
  defaultOpen?: boolean;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    type: initial?.type ?? "cash",
    provider: initial?.provider ?? "",
    openingBalance: initial?.openingBalance ?? "0",
    color: initial?.color ?? COLORS[0],
    icon: initial?.icon ?? "wallet",
    notes: initial?.notes ?? "",
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const response = await fetch(initial ? `/api/wallets/${initial.id}` : "/api/wallets", {
        method: initial ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          type: form.type,
          provider: form.provider || null,
          openingBalance: form.openingBalance,
          color: form.color,
          icon: form.icon,
          notes: form.notes || null,
        }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal menyimpan dompet.");
      toast.success(initial ? "Dompet diperbarui" : "Dompet dibuat");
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
            <Plus className="size-4" aria-hidden /> Dompet
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{initial ? "Ubah dompet" : "Tambah dompet"}</DialogTitle>
          <DialogDescription>Saldo awal adalah titik mulai; saldo berjalan dihitung dari transaksi.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Nama dompet" htmlFor="name">
            <Input
              id="name"
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="Contoh: BCA"
              required
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jenis" htmlFor="type">
              <Select id="type" value={form.type} onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}>
                {TYPES.map((type) => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Penyedia (opsional)" htmlFor="provider">
              <Input
                id="provider"
                value={form.provider ?? ""}
                onChange={(event) => setForm((prev) => ({ ...prev, provider: event.target.value }))}
                placeholder="BCA, DANA, GoPay…"
              />
            </Field>
          </div>

          <Field label="Saldo awal (IDR)" htmlFor="openingBalance" hint={initial ? "Perubahan saldo awal menggeser seluruh perhitungan." : "Gunakan 0 jika dompet baru."}>
            <Input
              id="openingBalance"
              inputMode="numeric"
              value={form.openingBalance}
              onChange={(event) => setForm((prev) => ({ ...prev, openingBalance: event.target.value }))}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Warna">
              <div className="flex flex-wrap gap-1.5">
                {COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Warna ${color}`}
                    onClick={() => setForm((prev) => ({ ...prev, color }))}
                    className={cn(
                      "size-7 rounded-lg border transition-transform",
                      form.color === color ? "scale-110 border-foreground" : "border-transparent",
                    )}
                    style={{ background: color }}
                  />
                ))}
              </div>
            </Field>
            <Field label="Ikon">
              <Select value={form.icon} onChange={(event) => setForm((prev) => ({ ...prev, icon: event.target.value }))}>
                {ICONS.map((icon) => (
                  <option key={icon} value={icon}>
                    {icon}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Catatan" htmlFor="notes">
            <Textarea
              id="notes"
              rows={2}
              value={form.notes ?? ""}
              onChange={(event) => setForm((prev) => ({ ...prev, notes: event.target.value }))}
              placeholder="Opsional"
            />
          </Field>

          {error ? (
            <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[11px] text-danger" role="alert">
              {error}
            </p>
          ) : null}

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
