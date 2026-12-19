"use client";

import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { requestPasswordReset } from "@/lib/auth-client";

export function ForgotPasswordForm({ mailConfigured }: { mailConfigured: boolean }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    await requestPasswordReset({ email: email.trim(), redirectTo: "/reset-password" }).catch(() => undefined);
    setLoading(false);
    setSent(true);
  };

  if (sent) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-semibold tracking-tight">Periksa emailmu</h2>
        <p className="text-xs leading-relaxed text-muted">
          Jika email <span className="font-medium text-foreground">{email}</span> terdaftar, kami sudah mengirim tautan
          reset password yang berlaku 60 menit.
        </p>
        {!mailConfigured ? (
          <p className="rounded-lg border border-warning/30 bg-warning-soft px-3 py-2 text-[11px] leading-relaxed text-warning">
            Provider email belum dikonfigurasi pada server ini, sehingga tautan disimpan di tabel <code>outbox_emails</code>.
            Administrator dapat mengambil tautan tersebut dari database.
          </p>
        ) : null}
        <Button asChild variant="outline" className="w-full">
          <Link href="/login">Kembali ke halaman masuk</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight">Lupa password</h2>
        <p className="text-xs text-muted">Masukkan email akunmu, kami akan mengirim tautan untuk membuat password baru.</p>
      </div>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email" htmlFor="email">
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            placeholder="nama@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Button type="submit" className="w-full" disabled={loading}>
          Kirim tautan reset
        </Button>
      </form>
      <p className="text-center text-[11px] text-muted">
        Ingat passwordmu?{" "}
        <Link href="/login" className="font-medium text-accent hover:underline">
          Masuk
        </Link>
      </p>
    </div>
  );
}
