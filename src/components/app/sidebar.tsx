"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { NAV_GROUPS, isActivePath } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-2.5" aria-label="FINORA AI">
      <span className="flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-[#04120c] shadow-lg shadow-emerald-500/20">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" aria-hidden>
          <path d="M5 19V9.5L12 4l7 5.5V19h-4.5v-5h-5v5H5Z" fill="currentColor" opacity="0.9" />
          <path d="M4 19h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="flex flex-col leading-tight">
        <span className="text-[13px] font-semibold tracking-tight text-foreground">FINORA AI</span>
        <span className="truncate text-[9px] uppercase tracking-[0.13em] text-muted-dim">Your money. Your intelligence.</span>
      </span>
    </Link>
  );
}

export function Sidebar({ unread }: { unread: number }) {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-surface/70 backdrop-blur lg:flex">
      <div className="flex h-16 items-center border-b border-border px-4">
        <Brand />
      </div>

      <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-2 py-4" aria-label="Navigasi utama">
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-dim">{group.title}</p>
            {group.items.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition-colors",
                    active ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-card-soft hover:text-foreground",
                  )}
                >
                  {active ? (
                    <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent" aria-hidden />
                  ) : null}
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{item.label}</span>
                  {item.href === "/notifications" && unread > 0 ? (
                    <span className="ml-auto rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-[#04120c]">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-border p-3">
        <div className="rounded-xl border border-border bg-card-soft p-3">
          <p className="text-[11px] font-medium text-foreground">Prinsip FINORA</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            Semua angka dihitung dari transaksi yang kamu konfirmasi — tidak ada data karangan.
          </p>
        </div>
      </div>
    </aside>
  );
}
