"use client";

import { useEffect } from "react";
import { RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("[finora] render error", error);
  }, [error]);

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-lg font-semibold tracking-tight">Terjadi kesalahan saat memuat halaman</h1>
      <p className="max-w-md text-xs leading-relaxed text-muted">
        Coba muat ulang. Jika masalah berlanjut, periksa koneksi database dan log server.
        {error.digest ? ` (kode: ${error.digest})` : ""}
      </p>
      <Button size="sm" onClick={reset}>
        <RotateCcw className="size-3.5" aria-hidden /> Coba lagi
      </Button>
    </div>
  );
}
