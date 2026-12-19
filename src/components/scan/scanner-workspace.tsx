"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { formatIDR, parseAmountInput } from "@/lib/money";

export type ReceiptPayload = {
  id: string;
  status: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  extraction: {
    merchant_name: string | null;
    transaction_date: string | null;
    transaction_time: string | null;
    total_amount: number | null;
    subtotal: number | null;
    tax: number | null;
    discount: number | null;
    payment_method: string | null;
    transaction_reference: string | null;
    transaction_type: "income" | "expense";
    category: string | null;
    currency: string;
    items: Array<{ description?: string | null; quantity?: number | null; unit_price?: number | null; total?: number | null }>;
    confidence: Record<string, number>;
    uncertain_fields: string[];
  } | null;
  confidence: Record<string, number> | null;
  uncertainFields: string[] | null;
  errorMessage: string | null;
  duplicates: Array<{ id: string; source: string; merchant: string | null; amount: number | null; date: string | null; reason: string }>;
  aiConfigured: boolean;
  transactionId: string | null;
};

type Option = { id: string; name: string; type?: string };

const PAYMENT_METHODS = ["Tunai", "Transfer Bank", "QRIS", "Kartu Debit", "Kartu Kredit", "E-Wallet", "Lainnya"];

export function ScannerWorkspace({
  wallets,
  categories,
  recent,
  engine,
  engineNote,
}: {
  wallets: Option[];
  categories: Option[];
  recent: ScannerReceipt[];
  engine: "openai" | "local" | "none";
  engineNote: string;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [active, setActive] = useState<ScannerReceipt | null>(null);

  const upload = (file: File) => {
    setUploadError(null);
    setUploading(true);
    setProgress(0);

    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/scan");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      setUploading(false);
      try {
        const payload = JSON.parse(xhr.responseText) as { data?: ScannerReceipt; error?: { message: string } };
        if (xhr.status >= 200 && xhr.status < 300 && payload.data) {
          setActive(payload.data);
          if (payload.data.extraction) toast.success("Dokumen terbaca — periksa hasilnya");
          else if (!payload.data.aiConfigured) toast.info("Ekstraksi nonaktif — isi data secara manual");
          else toast.warning("Dokumen tersimpan, tetapi ekstraksi gagal. Coba lagi atau isi manual.");
          router.refresh();
        } else {
          setUploadError(payload.error?.message ?? "Unggahan gagal.");
        }
      } catch {
        setUploadError("Respons server tidak valid.");
      }
    };
    xhr.onerror = () => {
      setUploading(false);
      setUploadError("Koneksi gagal saat mengunggah.");
    };
    xhr.send(formData);
  };

  const loadReceipt = async (id: string) => {
    const response = await fetch(`/api/scan/${id}`);
    const payload = (await response.json()) as { data?: ScannerReceipt; error?: { message: string } };
    if (!response.ok || !payload.data) {
      toast.error(payload.error?.message ?? "Gagal memuat dokumen.");
      return;
    }
    setActive(payload.data);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (active) {
    return (
      <ReviewPanel
        receipt={active}
        wallets={wallets}
        categories={categories}
        engine={engine}
        onCancel={() => setActive(null)}
        onDone={() => {
          setActive(null);
          router.refresh();
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      {engine === "none" ? (
        <Card className="border-warning/30 bg-warning-soft/40">
          <CardContent className="flex flex-col gap-2 p-4 text-[11px] leading-relaxed text-warning sm:flex-row sm:items-center sm:justify-between">
            <span className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                Ekstraksi otomatis dimatikan. Unggah dokumen lalu isi data transaksi secara manual — tidak ada data yang
                dikarang.
              </span>
            </span>
          </CardContent>
        </Card>
      ) : (
        <Card className={engine === "local" ? "border-info/30 bg-info-soft/40" : "border-accent/25 bg-accent-soft/30"}>
          <CardContent className="flex flex-col gap-2 p-4 text-[11px] leading-relaxed sm:flex-row sm:items-center sm:justify-between">
            <span className={`flex items-start gap-2 ${engine === "local" ? "text-info" : "text-accent"}`}>
              {engine === "local" ? (
                <ScanLine className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <Sparkles className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <span>
                <span className="font-medium">{engine === "local" ? "Mesin lokal aktif" : "AI Vision aktif"}.</span>{" "}
                {engineNote}
              </span>
            </span>
          </CardContent>
        </Card>
      )}

      <Card className="panel">
        <CardContent className="p-5">
          <div
            className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border-strong bg-card-soft px-6 py-10 text-center"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files?.[0];
              if (file) upload(file);
            }}
          >
            <div className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
              {uploading ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ScanLine className="size-5" aria-hidden />}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {uploading ? `Mengunggah… ${progress}%` : "Unggah struk, bukti transfer, atau invoice"}
              </p>
              <p className="text-[11px] text-muted">JPG, PNG, WEBP, HEIC, atau PDF — maksimal 12 MB. Dokumen disimpan privat.</p>
            </div>

            {uploading ? (
              <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-border">
                <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${progress}%` }} />
              </div>
            ) : (
              <div className="flex flex-wrap justify-center gap-2">
                <Button size="sm" onClick={() => inputRef.current?.click()}>
                  <Upload className="size-4" aria-hidden /> Pilih berkas
                </Button>
                <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs text-foreground transition-colors hover:border-border-strong">
                  <ScanLine className="size-3.5" aria-hidden /> Kamera
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) upload(file);
                    }}
                  />
                </label>
                <input
                  ref={inputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
                  className="hidden"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) upload(file);
                  }}
                />
              </div>
            )}

            {uploadError ? (
              <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[11px] text-danger" role="alert">
                {uploadError}
              </p>
            ) : null}

            <p className="flex items-center gap-1 text-[10px] text-muted-dim">
              <ShieldCheck className="size-3" aria-hidden /> Hanya akunmu yang dapat membuka dokumen ini.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Menunggu konfirmasi</CardTitle>
            <p className="text-[11px] text-muted">Dokumen yang belum menjadi transaksi.</p>
          </div>
          <Badge tone="neutral">{recent.length}</Badge>
        </CardHeader>
        <CardContent className="space-y-2">
          {recent.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-[11px] text-muted">
              Tidak ada dokumen menunggu. Unggah struk baru untuk memulai.
            </p>
          ) : (
            recent.map((receipt) => (
              <button
                key={receipt.id}
                type="button"
                onClick={() => loadReceipt(receipt.id)}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-card-soft p-3 text-left transition-colors hover:border-border-strong"
              >
                <span className="flex size-9 items-center justify-center rounded-lg bg-card text-muted">
                  <FileText className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-foreground">{receipt.fileName}</span>
                  <span className="block text-[10px] text-muted">
                    {receipt.extraction?.merchant_name ?? "Belum terbaca"}
                    {receipt.extraction?.total_amount ? ` · ${formatIDR(receipt.extraction.total_amount)}` : ""}
                  </span>
                </span>
                <Badge tone={receipt.extraction ? "success" : receipt.errorMessage ? "warning" : "neutral"}>
                  {receipt.extraction ? "Siap ditinjau" : "Isi manual"}
                </Badge>
              </button>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-4 text-[11px] leading-relaxed text-muted">
          <strong className="font-medium text-foreground">Alur FINORA:</strong> unggah → AI membaca → validasi skema → deteksi
          duplikat → kamu meninjau → konfirmasi → transaksi tersimpan → saldo, anggaran, dan laporan diperbarui.
        </CardContent>
      </Card>
    </div>
  );
}

export type ScannerReceipt = Omit<ReceiptPayload, "createdAt"> & { createdAt: string };

export function ReviewPanel({
  receipt,
  wallets,
  categories,
  onCancel,
  onDone,
  engine,
}: {
  receipt: ScannerReceipt;
  wallets: Option[];
  categories: Option[];
  onCancel: () => void;
  onDone: () => void;
  engine: "openai" | "local" | "none";
}) {
  const router = useRouter();
  const extraction = receipt.extraction;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [type, setType] = useState<"expense" | "income">(extraction?.transaction_type ?? "expense");
  const [amount, setAmount] = useState(extraction?.total_amount ? String(extraction.total_amount) : "");
  const [merchant, setMerchant] = useState(extraction?.merchant_name ?? "");
  const [date, setDate] = useState(extraction?.transaction_date ?? new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState(extraction?.transaction_time ?? "12:00");
  const [walletId, setWalletId] = useState(wallets[0]?.id ?? "");
  const [categoryId, setCategoryId] = useState(
    categories.find((category) => category.name.toLowerCase() === (extraction?.category ?? "").toLowerCase())?.id ?? "",
  );
  const [paymentMethod, setPaymentMethod] = useState(extraction?.payment_method ?? "");
  const [description, setDescription] = useState("");
  const [reference, setReference] = useState(extraction?.transaction_reference ?? "");

  const filteredCategories = categories.filter((category) => !category.type || category.type === type);
  const confidence = receipt.confidence ?? extraction?.confidence ?? {};
  const uncertain = receipt.uncertainFields ?? extraction?.uncertain_fields ?? [];
  const missingAmount = !amount.trim();
  const fileUrl = `/api/receipts/${receipt.id}/file`;

  const confirm = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (missingAmount || parseAmountInput(amount).lessThanOrEqualTo(0)) {
      setError("Nominal wajib diisi dan lebih besar dari 0.");
      return;
    }
    if (!categoryId) {
      setError("Pilih kategori terlebih dahulu.");
      return;
    }
    if (!walletId) {
      setError("Pilih dompet terlebih dahulu.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(`/api/scan/${receipt.id}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiptId: receipt.id,
          type,
          amount,
          walletId,
          categoryId,
          merchant: merchant || null,
          description: description || null,
          occurredAt: `${date}T${time.length === 5 ? `${time}:00` : time}`,
          paymentMethod: paymentMethod || null,
          reference: reference || null,
        }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal menyimpan transaksi.");
      toast.success("Transaksi tersimpan dari dokumen");
      onDone();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  };

  const retry = async () => {
    setSaving(true);
    const response = await fetch(`/api/scan/${receipt.id}`, { method: "POST" });
    setSaving(false);
    if (!response.ok) {
      toast.error("Ekstraksi ulang gagal.");
      return;
    }
    toast.success("Ekstraksi ulang selesai");
    router.refresh();
  };

  const discard = async () => {
    if (!window.confirm("Buang dokumen ini? Tindakan ini tidak menghapus transaksi yang sudah dikonfirmasi.")) return;
    const response = await fetch(`/api/scan/${receipt.id}`, { method: "DELETE" });
    if (!response.ok) {
      toast.error("Gagal membuang dokumen.");
      return;
    }
    toast.success("Dokumen dibuang");
    onCancel();
    router.refresh();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Card className="h-fit">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Dokumen asli</CardTitle>
          <a href={fileUrl} target="_blank" rel="noreferrer" className="text-[11px] text-accent hover:underline">
            Buka di tab baru
          </a>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="overflow-hidden rounded-xl border border-border bg-card-soft">
            {receipt.mimeType === "application/pdf" ? (
              <div className="flex h-64 flex-col items-center justify-center gap-2 text-xs text-muted">
                <FileText className="size-8" aria-hidden />
                PDF — buka di tab baru untuk melihat
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={fileUrl}
                alt={`Bukti ${receipt.fileName}`}
                className="max-h-[420px] w-full object-contain"
                loading="eager"
              />
            )}
          </div>
          <p className="break-all text-[10px] text-muted-dim">{receipt.fileName}</p>

          {receipt.duplicates.length ? (
            <div className="space-y-2 rounded-xl border border-warning/30 bg-warning-soft/50 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-warning">
                <AlertTriangle className="size-3.5" aria-hidden /> Kemungkinan duplikat
              </p>
              {receipt.duplicates.map((duplicate) => (
                <p key={`${duplicate.source}-${duplicate.id}`} className="text-[10px] leading-relaxed text-warning">
                  {duplicate.reason}
                  {duplicate.amount ? ` (${formatIDR(duplicate.amount)})` : ""}
                </p>
              ))}
              <p className="text-[10px] text-warning/80">Kamu tetap bisa menyimpan jika ini transaksi berbeda.</p>
            </div>
          ) : null}

          {receipt.errorMessage ? (
            <div className="space-y-2 rounded-xl border border-border bg-card-soft p-3">
              <p className="text-[11px] leading-relaxed text-muted">{receipt.errorMessage}</p>
              {receipt.aiConfigured ? (
                <Button size="sm" variant="outline" onClick={retry} disabled={saving}>
                  <RefreshCw className="size-3.5" aria-hidden /> Coba ekstraksi ulang
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Tinjau hasil</CardTitle>
            <p className="text-[11px] text-muted">Periksa sebelum menyimpan — semua isian bisa kamu ubah.</p>
          </div>
          <Badge tone={extraction ? "success" : "warning"}>
            <Sparkles className="size-3" aria-hidden />{" "}
            {extraction ? (engine === "local" ? "OCR lokal" : "AI Vision") : "Manual"}
          </Badge>
        </CardHeader>
        <CardContent>
          <form onSubmit={confirm} className="space-y-4" noValidate>
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-card-soft p-1">
              {(["expense", "income"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setType(option)}
                  className={`rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    type === option ? "bg-card text-foreground shadow-sm" : "text-muted"
                  }`}
                >
                  {option === "expense" ? "Pengeluaran" : "Pemasukan"}
                </button>
              ))}
            </div>

            <Field
              label="Nominal (IDR)"
              htmlFor="scanAmount"
              error={missingAmount ? "Nominal belum terisi — AI tidak menemukannya" : undefined}
              hint={confidence.total_amount !== undefined ? `Keyakinan AI: ${Math.round(confidence.total_amount * 100)}%` : undefined}
            >
              <Input
                id="scanAmount"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0"
                className="text-lg font-semibold tabular"
                autoFocus={missingAmount}
              />
            </Field>

            {uncertain.length ? (
              <p className="flex items-start gap-1.5 rounded-lg border border-warning/30 bg-warning-soft/60 px-2.5 py-2 text-[10px] text-warning">
                <AlertTriangle className="mt-0.5 size-3 shrink-0" aria-hidden />
                Field meragukan: {uncertain.join(", ")}
              </p>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Tanggal" htmlFor="scanDate">
                <Input id="scanDate" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              </Field>
              <Field label="Waktu" htmlFor="scanTime">
                <Input id="scanTime" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
              </Field>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Dompet" htmlFor="scanWallet">
                <Select id="scanWallet" value={walletId} onChange={(event) => setWalletId(event.target.value)}>
                  {wallets.map((wallet) => (
                    <option key={wallet.id} value={wallet.id}>
                      {wallet.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Kategori" htmlFor="scanCategory">
                <Select
                  id="scanCategory"
                  value={categoryId}
                  onChange={(event) => setCategoryId(event.target.value)}
                >
                  <option value="">Pilih kategori</option>
                  {filteredCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>

            <Field label="Merchant / lawan transaksi" htmlFor="scanMerchant">
              <Input id="scanMerchant" value={merchant} onChange={(event) => setMerchant(event.target.value)} placeholder="Nama toko atau pengirim" />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Metode pembayaran" htmlFor="scanMethod">
                <Select id="scanMethod" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}>
                  <option value="">Tidak dicatat</option>
                  {PAYMENT_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Referensi" htmlFor="scanReference">
                <Input id="scanReference" value={reference} onChange={(event) => setReference(event.target.value)} placeholder="No. referensi" />
              </Field>
            </div>

            <Field label="Deskripsi" htmlFor="scanDescription">
              <Textarea
                id="scanDescription"
                rows={2}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Opsional — mis. 'Belanja mingguan'"
              />
            </Field>

            {extraction?.items?.length ? (
              <div className="rounded-xl border border-border bg-card-soft p-3">
                <p className="mb-1.5 text-[10px] uppercase tracking-[0.1em] text-muted-dim">Item terdeteksi</p>
                <ul className="space-y-1 text-[11px] text-muted">
                  {extraction.items.slice(0, 6).map((item, index) => (
                    <li key={index} className="flex justify-between gap-2">
                      <span className="truncate">{item.description ?? "Item"}</span>
                      <span className="tabular">{item.total ? formatIDR(item.total) : "—"}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {error ? (
              <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[11px] text-danger" role="alert">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button type="button" variant="ghost" size="sm" onClick={discard}>
                <Trash2 className="size-3.5" aria-hidden /> Buang
              </Button>
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={onCancel}>
                  Batal
                </Button>
                <Button type="submit" loading={saving}>
                  <CheckCircle2 className="size-4" aria-hidden /> Konfirmasi & simpan
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
