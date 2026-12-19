"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Check, ScanLine, Sparkles, Target, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Brand } from "@/components/app/sidebar";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Step = 0 | 1 | 2 | 3;

const STEPS = ["Selamat datang", "Profil", "Dompet pertama", "Pindai AI"] as const;

export function OnboardingWizard({ defaultName }: { defaultName: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(0);
  const [loading, setStepLoading] = useState(false);
  const [fullName, setFullName] = useState(defaultName);
  const [walletName, setWalletName] = useState("Dompet Tunai");
  const [walletType, setWalletType] = useState("cash");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [error, setError] = useState<string | null>(null);

  const canContinue =
    step === 0 ? true : step === 1 ? fullName.trim().length >= 2 : step === 2 ? walletName.trim().length >= 2 : true;

  const finish = async () => {
    setStepLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          walletName: walletName.trim(),
          walletType,
          openingBalance,
        }),
      });
      const payload = (await response.json()) as { error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Gagal menyimpan data.");
      toast.success("Akun siap digunakan");
      router.push("/dashboard");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Terjadi kesalahan.");
      setStepLoading(false);
    }
  };

  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(100%_70%_at_50%_0%,rgba(16,185,129,0.12),transparent_60%)]" />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-2xl flex-col px-5 py-8">
        <div className="flex items-center justify-between">
          <Brand />
          <span className="text-[11px] text-muted-dim">Langkah {step + 1} dari {STEPS.length}</span>
        </div>

        <div className="mt-6 flex gap-1.5" aria-hidden>
          {STEPS.map((label, index) => (
            <span
              key={label}
              className={cn("h-1 flex-1 rounded-full transition-colors", index <= step ? "bg-accent" : "bg-border")}
            />
          ))}
        </div>

        <div className="mt-8 flex-1">
          {step === 0 ? (
            <div className="space-y-5 animate-rise">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
                <Sparkles className="size-3" aria-hidden /> FINORA AI
              </span>
              <h1 className="text-2xl font-semibold leading-tight tracking-tight text-balance sm:text-3xl">
                Keuangan pribadimu, dengan inteligensi yang jujur.
              </h1>
              <p className="text-sm leading-relaxed text-muted">
                Kami akan menyiapkan profil, dompet pertama, dan pengaturan mata uang (IDR, Asia/Jakarta). Semua angka
                dihitung dari transaksi yang kamu konfirmasi — bukan perkiraan.
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {[
                  { icon: Wallet, title: "Dompet", body: "Saldo berbasis ledger" },
                  { icon: ScanLine, title: "Pindai AI", body: "Struk & bukti transfer" },
                  { icon: Target, title: "Target", body: "Anggaran & tabungan" },
                ].map((item) => (
                  <div key={item.title} className="rounded-xl border border-border bg-card p-3">
                    <item.icon className="size-4 text-accent" aria-hidden />
                    <p className="mt-2 text-xs font-medium">{item.title}</p>
                    <p className="text-[11px] text-muted">{item.body}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="space-y-5 animate-rise">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Perkenalkan dirimu</h1>
                <p className="mt-1 text-xs text-muted">Nama ini muncul di sapaan dasbor dan laporan PDF.</p>
              </div>
              <Field label="Nama lengkap" htmlFor="fullName">
                <Input
                  id="fullName"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Nama kamu"
                  autoFocus
                />
              </Field>
              <div className="rounded-xl border border-border bg-card p-3 text-[11px] text-muted">
                Mata uang: <span className="font-medium text-foreground">IDR (Rupiah)</span> · Zona waktu:{" "}
                <span className="font-medium text-foreground">Asia/Jakarta</span>
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="space-y-5 animate-rise">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Dompet pertama</h1>
                <p className="mt-1 text-xs text-muted">Masukkan saldo awal — ini titik mulai perhitungan saldo.</p>
              </div>
              <Field label="Nama dompet" htmlFor="walletName">
                <Input id="walletName" value={walletName} onChange={(event) => setWalletName(event.target.value)} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Jenis" htmlFor="walletType">
                  <Select id="walletType" value={walletType} onChange={(event) => setWalletType(event.target.value)}>
                    <option value="cash">Tunai</option>
                    <option value="bank">Bank</option>
                    <option value="ewallet">E-wallet</option>
                    <option value="savings">Tabungan</option>
                    <option value="credit">Kartu kredit</option>
                    <option value="other">Lainnya</option>
                  </Select>
                </Field>
                <Field label="Saldo awal" htmlFor="openingBalance" hint="Contoh: 1.500.000">
                  <Input
                    id="openingBalance"
                    inputMode="numeric"
                    value={openingBalance}
                    onChange={(event) => setOpeningBalance(event.target.value)}
                  />
                </Field>
              </div>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="space-y-5 animate-rise">
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">Pindai struk, biarkan AI membaca</h1>
                <p className="mt-1 text-xs text-muted">
                  Unggah struk atau bukti transfer. AI mengekstrak merchant, tanggal, dan nominal — kamu tetap yang
                  mengonfirmasi sebelum tersimpan.
                </p>
              </div>
              <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                {[
                  "AI tidak pernah mengarang nominal yang tidak terbaca.",
                  "Dokumen asli disimpan privat dan hanya bisa diakses akunmu.",
                  "Transaksi baru masuk ke saldo setelah kamu tekan Konfirmasi.",
                ].map((item) => (
                  <p key={item} className="flex items-start gap-2 text-[11px] text-muted">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-accent" aria-hidden />
                    {item}
                  </p>
                ))}
              </div>
              <div className="rounded-xl border border-dashed border-border bg-card-soft p-4 text-[11px] text-muted">
                Kamu bisa mulai dari <span className="font-medium text-foreground">Pindai AI</span> atau menambah
                transaksi manual kapan saja.
              </div>
              {error ? <p className="text-[11px] text-danger">{error}</p> : null}
            </div>
          ) : null}
        </div>

        <div className="mt-8 flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            onClick={() => setStep((current) => (current === 0 ? 0 : ((current - 1) as Step)))}
            disabled={step === 0}
          >
            Kembali
          </Button>
          {step < 3 ? (
            <Button onClick={() => setStep((current) => (current + 1) as Step)} disabled={!canContinue}>
              Lanjut <ArrowRight className="size-4" aria-hidden />
            </Button>
          ) : (
            <Button onClick={finish} loading={loading} disabled={loading}>
              Buka dasbor <ArrowRight className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
