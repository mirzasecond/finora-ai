"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import Link from "next/link";
import { Download, KeyRound, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { authClient, signOut } from "@/lib/auth-client";

type Settings = {
  currency: string;
  timezone: string;
  theme: string;
  budgetWarningEnabled: boolean;
  billReminderEnabled: boolean;
  reportAvailableEnabled: boolean;
  savingsProgressEnabled: boolean;
};

type Category = { id: string; name: string; type: "income" | "expense"; color: string; isSystem: boolean; usageCount: number };

export function SettingsPanel({
  profileName,
  email,
  settings,
  categories,
}: {
  profileName: string;
  email: string;
  settings: Settings;
  categories: Category[];
}) {
  return (
    <div className="space-y-4">
      <ProfileSection initialName={profileName} email={email} />
      <PreferencesSection settings={settings} />
      <NotificationsSection settings={settings} />
      <CategoriesSection categories={categories} />
      <SecuritySection />
      <DataSection />
      <DangerSection />
    </div>
  );
}

function ProfileSection({ initialName, email }: { initialName: string; email: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [loading, setLoading] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const response = await fetch("/api/settings/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fullName: name }),
    });
    setLoading(false);
    if (!response.ok) {
      const payload = (await response.json()) as { error?: { message: string } };
      toast.error(payload.error?.message ?? "Gagal menyimpan profil.");
      return;
    }
    toast.success("Profil diperbarui");
    router.refresh();
  };

  return (
    <Card id="profil">
      <CardHeader>
        <CardTitle>Profil</CardTitle>
        <CardDescription>Nama ini tampil di dasbor dan laporan.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama lengkap">
            <Input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
          </Field>
          <Field label="Email" hint="Email dipakai untuk masuk dan reset password.">
            <Input value={email} disabled />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" loading={loading}>
              <Save className="size-3.5" aria-hidden /> Simpan profil
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function PreferencesSection({ settings }: { settings: Settings }) {
  const router = useRouter();
  const [form, setForm] = useState(settings);
  const [loading, setLoading] = useState(false);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currency: form.currency, timezone: form.timezone, theme: form.theme }),
    });
    setLoading(false);
    if (!response.ok) {
      toast.error("Gagal menyimpan preferensi.");
      return;
    }
    toast.success("Preferensi diperbarui");
    if (typeof window !== "undefined") {
      localStorage.setItem("finora-theme", form.theme);
      document.documentElement.classList.toggle("dark", form.theme !== "light");
    }
    router.refresh();
  };

  return (
    <Card id="preferensi">
      <CardHeader>
        <CardTitle>Preferensi</CardTitle>
        <CardDescription>Mata uang dan zona waktu memengaruhi batas hari/bulan pada perhitungan.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={save} className="grid gap-3 sm:grid-cols-3">
          <Field label="Mata uang">
            <Select value={form.currency} onChange={(event) => setForm((prev) => ({ ...prev, currency: event.target.value }))}>
              <option value="IDR">IDR — Rupiah</option>
            </Select>
          </Field>
          <Field label="Zona waktu">
            <Select value={form.timezone} onChange={(event) => setForm((prev) => ({ ...prev, timezone: event.target.value }))}>
              <option value="Asia/Jakarta">Asia/Jakarta (WIB)</option>
              <option value="Asia/Makassar">Asia/Makassar (WITA)</option>
              <option value="Asia/Jayapura">Asia/Jayapura (WIT)</option>
            </Select>
          </Field>
          <Field label="Tema">
            <Select value={form.theme} onChange={(event) => setForm((prev) => ({ ...prev, theme: event.target.value }))}>
              <option value="dark">Gelap</option>
              <option value="light">Terang</option>
              <option value="system">Ikuti sistem</option>
            </Select>
          </Field>
          <div className="sm:col-span-3">
            <Button type="submit" size="sm" loading={loading}>
              <Save className="size-3.5" aria-hidden /> Simpan preferensi
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function NotificationsSection({ settings }: { settings: Settings }) {
  const router = useRouter();
  const [form, setForm] = useState(settings);
  const [loading, setLoading] = useState(false);

  const toggle = (key: keyof Settings) => setForm((prev) => ({ ...prev, [key]: !prev[key] }));

  const save = async () => {
    setLoading(true);
    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    setLoading(false);
    if (!response.ok) {
      toast.error("Gagal menyimpan preferensi notifikasi.");
      return;
    }
    toast.success("Preferensi notifikasi disimpan");
    router.refresh();
  };

  const items: Array<{ key: keyof Settings; label: string; description: string }> = [
    { key: "budgetWarningEnabled", label: "Peringatan anggaran", description: "Saat anggaran mencapai 70%, 90%, atau terlampaui." },
    { key: "billReminderEnabled", label: "Pengingat tagihan", description: "Sebelum tagihan berulang jatuh tempo." },
    { key: "reportAvailableEnabled", label: "Laporan bulanan", description: "Ketika ringkasan bulan sebelumnya tersedia." },
    { key: "savingsProgressEnabled", label: "Progres tabungan", description: "Ketika target tabungan tercapai." },
  ];

  return (
    <Card id="notifikasi">
      <CardHeader>
        <CardTitle>Notifikasi</CardTitle>
        <CardDescription>Pilih pemberitahuan yang ingin kamu terima di aplikasi.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.map((item) => (
          <label key={item.key} className="flex items-start justify-between gap-3 rounded-xl border border-border bg-card-soft p-3">
            <span className="space-y-0.5">
              <span className="block text-xs font-medium text-foreground">{item.label}</span>
              <span className="block text-[11px] text-muted">{item.description}</span>
            </span>
            <input
              type="checkbox"
              checked={Boolean(form[item.key])}
              onChange={() => toggle(item.key)}
              className="mt-0.5 size-4 accent-emerald-500"
              aria-label={item.label}
            />
          </label>
        ))}
        <Button size="sm" onClick={save} loading={loading}>
          <Save className="size-3.5" aria-hidden /> Simpan notifikasi
        </Button>
      </CardContent>
    </Card>
  );
}

function CategoriesSection({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [loading, setLoading] = useState(false);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const response = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, type, icon: "tag", color: "#64748b" }),
    });
    setLoading(false);
    if (!response.ok) {
      const payload = (await response.json()) as { error?: { message: string } };
      toast.error(payload.error?.message ?? "Gagal menambah kategori.");
      return;
    }
    setName("");
    toast.success("Kategori ditambahkan");
    router.refresh();
  };

  const remove = async (id: string, label: string) => {
    if (!window.confirm(`Hapus kategori ${label}?`)) return;
    const response = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    if (!response.ok) {
      const payload = (await response.json()) as { error?: { message: string } };
      toast.error(payload.error?.message ?? "Kategori tidak dapat dihapus.");
      return;
    }
    toast.success("Kategori dihapus");
    router.refresh();
  };

  return (
    <Card id="kategori">
      <CardHeader>
        <CardTitle>Kategori</CardTitle>
        <CardDescription>Kategori dipakai untuk anggaran dan analisis. Kategori yang sudah dipakai tidak dapat dihapus.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <form onSubmit={add} className="grid gap-2 sm:grid-cols-[1fr_140px_auto]">
          <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="Nama kategori baru" required />
          <Select value={type} onChange={(event) => setType(event.target.value as "expense" | "income")}>
            <option value="expense">Pengeluaran</option>
            <option value="income">Pemasukan</option>
          </Select>
          <Button type="submit" size="sm" loading={loading}>
            Tambah
          </Button>
        </form>

        <div className="grid gap-2 sm:grid-cols-2">
          {categories.map((category) => (
            <div key={category.id} className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card-soft px-3 py-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="size-2 rounded-full" style={{ background: category.color }} aria-hidden />
                <span className="truncate text-[11px] text-foreground">{category.name}</span>
                <Badge tone={category.type === "income" ? "success" : "neutral"}>{category.type === "income" ? "Masuk" : "Keluar"}</Badge>
              </span>
              <span className="flex items-center gap-2">
                <span className="text-[10px] text-muted-dim">{category.usageCount}×</span>
                <button
                  type="button"
                  onClick={() => remove(category.id, category.name)}
                  className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger"
                  aria-label={`Hapus ${category.name}`}
                >
                  <Trash2 className="size-3" />
                </button>
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function SecuritySection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    const { error } = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
    setLoading(false);
    if (error) {
      toast.error(error.message ?? "Gagal mengganti password.");
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    toast.success("Password diperbarui. Sesi lain telah dikeluarkan.");
  };

  return (
    <Card id="keamanan">
      <CardHeader>
        <CardTitle>Keamanan</CardTitle>
        <CardDescription>Password disimpan sebagai hash scrypt oleh Better Auth.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
          <Field label="Password saat ini">
            <Input type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
          </Field>
          <Field label="Password baru" hint="Minimal 8 karakter.">
            <Input type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
          </Field>
          <div className="sm:col-span-2">
            <Button type="submit" size="sm" variant="secondary" loading={loading}>
              <KeyRound className="size-3.5" aria-hidden /> Ganti password
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function DataSection() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);

  const restore = async (file: File) => {
    if (!window.confirm("Restore akan MENGGANTI seluruh data keuangan saat ini dengan isi backup. Lanjutkan?")) return;
    setLoading(true);
    try {
      const text = await file.text();
      const backup = JSON.parse(text) as unknown;
      const response = await fetch("/api/settings/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backup }),
      });
      const payload = (await response.json()) as { data?: { restoredTransactions: number }; error?: { message: string } };
      if (!response.ok) throw new Error(payload.error?.message ?? "Restore gagal.");
      toast.success(`Restore selesai — ${payload.data?.restoredTransactions ?? 0} transaksi dipulihkan`);
      router.refresh();
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : "Berkas backup tidak valid.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card id="data">
      <CardHeader>
        <CardTitle>Data & backup</CardTitle>
        <CardDescription>Ekspor seluruh data sebagai JSON, atau unduh transaksi dalam CSV/Excel.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/api/settings/backup">
              <Download className="size-3.5" aria-hidden /> Backup JSON
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/api/transactions/export?format=csv">
              <Download className="size-3.5" aria-hidden /> Transaksi CSV
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/api/transactions/export?format=xlsx">
              <Download className="size-3.5" aria-hidden /> Transaksi Excel
            </Link>
          </Button>
          <Button size="sm" variant="secondary" loading={loading} onClick={() => fileRef.current?.click()}>
            <Upload className="size-3.5" aria-hidden /> Restore backup
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void restore(file);
              event.target.value = "";
            }}
          />
        </div>
        <p className="text-[11px] leading-relaxed text-muted">
          Backup JSON berisi profil, dompet, kategori, transaksi, anggaran, target, tagihan berulang, utang, dan percakapan AI.
          Berkas bukti (gambar) tidak disertakan karena disimpan di object storage privat.
        </p>
      </CardContent>
    </Card>
  );
}

function DangerSection() {
  const router = useRouter();
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const remove = async () => {
    setLoading(true);
    const response = await fetch("/api/settings/delete-account", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm }),
    });
    const payload = (await response.json()) as { error?: { message: string } };
    setLoading(false);
    if (!response.ok) {
      toast.error(payload.error?.message ?? "Gagal menghapus akun.");
      return;
    }
    await signOut().catch(() => undefined);
    toast.success("Akun dan seluruh data dihapus");
    router.push("/login");
    router.refresh();
  };

  return (
    <Card id="hapus-akun" className="border-danger/30">
      <CardHeader>
        <CardTitle className="text-danger">Hapus akun</CardTitle>
        <CardDescription>
          Menghapus akun akan menghapus seluruh dompet, transaksi, dokumen, anggaran, dan target secara permanen. Tindakan ini
          tidak dapat dibatalkan.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <Field label='Ketik "HAPUS AKUN" untuk konfirmasi'>
          <Input value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="HAPUS AKUN" />
        </Field>
        <Button variant="danger" size="sm" disabled={confirm !== "HAPUS AKUN"} loading={loading} onClick={remove}>
          <Trash2 className="size-3.5" aria-hidden /> Hapus akun permanen
        </Button>
      </CardContent>
    </Card>
  );
}
