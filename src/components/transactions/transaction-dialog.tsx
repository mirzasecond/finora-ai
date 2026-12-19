"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { ArrowLeftRight, ArrowUpRight, ArrowDownLeft, Plus } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { parseAmountInput } from "@/lib/money";
import { cn } from "@/lib/utils";

export type TxOption = { id: string; name: string; type?: string; color?: string };



const schema = z
  .object({
    type: z.enum(["expense", "income", "transfer"]),
    amount: z.string().min(1, "Nominal wajib diisi").refine((value) => parseAmountInput(value).greaterThan(0), "Nominal harus lebih besar dari 0"),
    walletId: z.string().min(1, "Pilih dompet"),
    transferWalletId: z.string().optional(),
    categoryId: z.string().optional(),
    merchant: z.string().max(120).optional(),
    description: z.string().max(500).optional(),
    occurredAt: z.string().min(1, "Tanggal wajib diisi"),
    paymentMethod: z.string().optional(),
    reference: z.string().max(120).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.type === "transfer") {
      if (!value.transferWalletId) ctx.addIssue({ code: "custom", path: ["transferWalletId"], message: "Pilih dompet tujuan" });
      if (value.transferWalletId && value.transferWalletId === value.walletId)
        ctx.addIssue({ code: "custom", path: ["transferWalletId"], message: "Dompet tujuan harus berbeda" });
    } else if (!value.categoryId) {
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Pilih kategori" });
    }
  });

export type TransactionInitial = {
  id: string;
  type: "expense" | "income" | "transfer";
  amount: string;
  walletId: string;
  transferWalletId: string | null;
  categoryId: string | null;
  merchant: string | null;
  description: string | null;
  paymentMethod: string | null;
  reference: string | null;
  occurredAtInput: string;
};

type FormValues = z.infer<typeof schema>;

const PAYMENT_METHODS = ["Tunai", "Transfer Bank", "QRIS", "Kartu Debit", "Kartu Kredit", "E-Wallet", "Lainnya"];

export function TransactionDialog({
  wallets,
  categories,
  initial,
  defaultOpen = false,
  trigger,
  defaultType = "expense",
  onSaved,
}: {
  wallets: TxOption[];
  categories: TxOption[];
  initial?: TransactionInitial;
  defaultOpen?: boolean;
  trigger?: React.ReactNode;
  defaultType?: "expense" | "income" | "transfer";
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: initial?.type ?? defaultType,
      amount: initial?.amount ?? "",
      walletId: initial?.walletId ?? wallets[0]?.id ?? "",
      transferWalletId: initial?.transferWalletId ?? "",
      categoryId: initial?.categoryId ?? "",
      merchant: initial?.merchant ?? "",
      description: initial?.description ?? "",
      occurredAt: initial?.occurredAtInput ?? new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16),
      paymentMethod: initial?.paymentMethod ?? "",
      reference: initial?.reference ?? "",
    },
  });

  const type = form.watch("type");

  const filteredCategories = categories.filter((category) => !category.type || category.type === type);

  const submit = form.handleSubmit(async (values) => {
    setError(null);
    const payload = {
      type: values.type,
      amount: form.getValues("amount"),
      walletId: values.walletId,
      transferWalletId: values.type === "transfer" ? values.transferWalletId : null,
      categoryId: values.type === "transfer" ? null : values.categoryId,
      merchant: values.merchant || null,
      description: values.description || null,
      occurredAt: values.occurredAt,
      paymentMethod: values.paymentMethod || null,
      reference: values.reference || null,
    };

    try {
      const response = await fetch(initial ? `/api/transactions/${initial.id}` : "/api/transactions", {
        method: initial ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(result.error?.message ?? "Gagal menyimpan transaksi.");
      toast.success(initial ? "Transaksi diperbarui" : "Transaksi tersimpan");
      setOpen(false);
      form.reset();
      onSaved?.();
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Terjadi kesalahan.");
    }
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button size="sm">
            <Plus className="size-4" aria-hidden /> Transaksi
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Ubah transaksi" : "Tambah transaksi"}</DialogTitle>
          <DialogDescription>Perubahan langsung memengaruhi saldo dompet, anggaran, dan laporan.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-card-soft p-1">
            {[
              { value: "expense", label: "Pengeluaran", icon: ArrowUpRight },
              { value: "income", label: "Pemasukan", icon: ArrowDownLeft },
              { value: "transfer", label: "Transfer", icon: ArrowLeftRight },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => form.setValue("type", option.value as FormValues["type"])}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors",
                  type === option.value ? "bg-card text-foreground shadow-sm" : "text-muted hover:text-foreground",
                )}
              >
                <option.icon className="size-3.5" aria-hidden />
                {option.label}
              </button>
            ))}
          </div>

          <Field label="Nominal (IDR)" htmlFor="amount" error={form.formState.errors.amount?.message}>
            <Input
              id="amount"
              inputMode="numeric"
              placeholder="0"
              className="text-lg font-semibold tabular"
              {...form.register("amount")}
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={type === "transfer" ? "Dari dompet" : "Dompet"} htmlFor="walletId" error={form.formState.errors.walletId?.message}>
              <Select id="walletId" {...form.register("walletId")}>
                {wallets.map((wallet) => (
                  <option key={wallet.id} value={wallet.id}>
                    {wallet.name}
                  </option>
                ))}
              </Select>
            </Field>

            {type === "transfer" ? (
              <Field label="Ke dompet" htmlFor="transferWalletId" error={form.formState.errors.transferWalletId?.message}>
                <Select id="transferWalletId" {...form.register("transferWalletId")}>
                  <option value="">Pilih dompet tujuan</option>
                  {wallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <Field label="Kategori" htmlFor="categoryId" error={form.formState.errors.categoryId?.message}>
                <Select id="categoryId" {...form.register("categoryId")}>
                  <option value="">Pilih kategori</option>
                  {filteredCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Tanggal & waktu" htmlFor="occurredAt" error={form.formState.errors.occurredAt?.message}>
              <Input id="occurredAt" type="datetime-local" {...form.register("occurredAt")} />
            </Field>
            <Field label="Metode pembayaran" htmlFor="paymentMethod">
              <Select id="paymentMethod" {...form.register("paymentMethod")}>
                <option value="">Tidak dicatat</option>
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Merchant / lawan transaksi" htmlFor="merchant">
            <Input id="merchant" placeholder="Contoh: Indomaret" {...form.register("merchant")} />
          </Field>

          <Field label="Deskripsi" htmlFor="description">
            <Textarea id="description" rows={2} placeholder="Catatan tambahan (opsional)" {...form.register("description")} />
          </Field>

          {error ? (
            <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[11px] text-danger" role="alert">
              {error}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Batal
            </Button>
            <Button type="submit" loading={form.formState.isSubmitting}>
              {initial ? "Simpan perubahan" : "Simpan transaksi"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
