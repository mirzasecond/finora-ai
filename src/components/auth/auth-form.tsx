"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

type Mode = "login" | "register";

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "" });

  const isRegister = mode === "register";

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isRegister) {
        const { error: signUpError } = await authClient.signUp.email({
          name: form.name.trim(),
          email: form.email.trim(),
          password: form.password,
        });
        if (signUpError) throw new Error(signUpError.message ?? "Pendaftaran gagal.");
        router.push("/onboarding");
        router.refresh();
      } else {
        const { error: signInError } = await authClient.signIn.email({
          email: form.email.trim(),
          password: form.password,
        });
        if (signInError) throw new Error(signInError.message ?? "Email atau password salah.");
        router.push("/dashboard");
        router.refresh();
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight">{isRegister ? "Buat akun FINORA AI" : "Masuk ke FINORA AI"}</h2>
        <p className="text-xs text-muted">
          {isRegister
            ? "Satu akun untuk seluruh keuangan pribadimu. Data disimpan di PostgreSQL milikmu."
            : "Gunakan email dan password yang kamu daftarkan."}
        </p>
      </div>

      <form onSubmit={submit} className="space-y-4" noValidate>
        {isRegister ? (
          <Field label="Nama lengkap" htmlFor="name">
            <Input
              id="name"
              name="name"
              autoComplete="name"
              placeholder="Nama kamu"
              value={form.name}
              onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
              required
              minLength={2}
            />
          </Field>
        ) : null}

        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="nama@email.com"
            value={form.email}
            onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
            required
          />
        </Field>

        <Field
          label="Password"
          htmlFor="password"
          hint={isRegister ? "Minimal 8 karakter." : undefined}
        >
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            placeholder="••••••••"
            value={form.password}
            onChange={(event) => setForm((prev) => ({ ...prev, password: event.target.value }))}
            required
            minLength={isRegister ? 8 : undefined}
          />
        </Field>

        {error ? (
          <p className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-[11px] text-danger" role="alert">
            {error}
          </p>
        ) : null}

        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          {isRegister ? "Daftar" : "Masuk"}
        </Button>
      </form>

      <div className="space-y-2 text-center text-[11px] text-muted">
        {isRegister ? (
          <p>
            Sudah punya akun?{" "}
            <Link href="/login" className="font-medium text-accent hover:underline">
              Masuk
            </Link>
          </p>
        ) : (
          <>
            <p>
              Belum punya akun?{" "}
              <Link href="/register" className="font-medium text-accent hover:underline">
                Daftar gratis
              </Link>
            </p>
            <p>
              <Link href="/forgot-password" className="text-muted hover:text-foreground hover:underline">
                Lupa password?
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
