"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { resetPassword } from "@/lib/auth-client";

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!token) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Tautan tidak valid</h2>
        <p className="text-xs text-muted">Tautan reset password tidak memuat token. Minta tautan baru dari halaman lupa password.</p>
        <Button asChild variant="outline" className="w-full">
          <Link href="/forgot-password">Minta tautan baru</Link>
        </Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Password diperbarui</h2>
        <p className="text-xs text-muted">Password baru sudah aktif. Silakan masuk kembali.</p>
        <Button asChild className="w-full">
          <Link href="/login">Masuk</Link>
        </Button>
      </div>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Konfirmasi password tidak cocok.");
      return;
    }
    setLoading(true);
    const { error: resetError } = await resetPassword({ newPassword: password, token });
    setLoading(false);
    if (resetError) {
      setError(resetError.message ?? "Password gagal diperbarui.");
      return;
    }
    setDone(true);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight">Buat password baru</h2>
        <p className="text-xs text-muted">Gunakan minimal 8 karakter yang belum pernah kamu pakai.</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Password baru" htmlFor="password">
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Field label="Konfirmasi password" htmlFor="confirm">
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
        {error ? (
          <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[11px] text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={loading}>
          Simpan password baru
        </Button>
      </form>
    </div>
  );
}
