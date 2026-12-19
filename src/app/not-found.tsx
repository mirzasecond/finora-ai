import Link from "next/link";
import { Compass } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <Compass className="size-5" aria-hidden />
      </span>
      <div className="space-y-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent">404</p>
        <h1 className="text-xl font-semibold tracking-tight">Halaman tidak ditemukan</h1>
        <p className="max-w-sm text-xs leading-relaxed text-muted">
          Tautan yang kamu buka tidak tersedia. Kembali ke dasbor untuk melanjutkan.
        </p>
      </div>
      <Button asChild size="sm">
        <Link href="/dashboard">Ke dasbor</Link>
      </Button>
    </div>
  );
}
