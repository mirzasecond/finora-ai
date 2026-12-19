import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden bg-background">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_80%_at_20%_0%,rgba(16,185,129,0.10),transparent_55%)]" />
      <div className="relative mx-auto grid min-h-dvh w-full max-w-6xl grid-cols-1 lg:grid-cols-2">
        <div className="hidden flex-col justify-between border-r border-border p-10 lg:flex">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-[#04120c]">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden>
                <path d="M5 19V9.5L12 4l7 5.5V19h-4.5v-5h-5v5H5Z" fill="currentColor" opacity="0.9" />
                <path d="M4 19h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </span>
            <span className="text-sm font-semibold tracking-tight">FINORA AI</span>
          </Link>

          <div className="max-w-md space-y-5">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-balance">
              Uangmu rapi. Keputusanmu lebih tajam.
            </h1>
            <p className="text-sm leading-relaxed text-muted">
              Pindai struk dan bukti transfer, biarkan AI membacanya, lalu konfirmasi. Dasbor, anggaran, dan laporan
              diperbarui otomatis — semuanya dihitung dari data yang benar-benar kamu catat.
            </p>
            <ul className="space-y-3 text-xs text-muted">
              {[
                "Ekstraksi struk & bukti transfer dengan AI Vision",
                "Saldo dompet berbasis ledger, transfer tidak dihitung ganda",
                "Asisten AI menjawab dari perhitungan SQL, bukan tebakan",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-[11px] text-muted-dim">© {new Date().getFullYear()} FINORA AI · Your money. Your intelligence.</p>
        </div>

        <div className="flex items-center justify-center px-5 py-10 sm:px-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </div>
    </div>
  );
}
