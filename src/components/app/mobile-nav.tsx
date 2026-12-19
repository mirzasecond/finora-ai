"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, LayoutDashboard, Menu, Receipt, ScanLine, X } from "lucide-react";
import { useState } from "react";

import { Brand } from "@/components/app/sidebar";
import { NAV_GROUPS, isActivePath } from "@/lib/nav";
import { cn } from "@/lib/utils";

const PRIMARY = [
  { href: "/dashboard", label: "Dasbor", icon: LayoutDashboard },
  { href: "/transactions", label: "Transaksi", icon: Receipt },
  { href: "/scan", label: "Pindai", icon: ScanLine },
  { href: "/assistant", label: "Asisten", icon: Bot },
];

export function MobileNav({ unread }: { unread: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Navigasi seluler"
      >
        <div className="grid grid-cols-5">
          {PRIMARY.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[10px] transition-colors",
                  active ? "text-accent" : "text-muted",
                )}
              >
                <Icon className="size-[18px]" aria-hidden />
                {item.label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex flex-col items-center gap-1 py-2.5 text-[10px] text-muted"
            aria-label="Buka semua menu"
          >
            <span className="relative">
              <Menu className="size-[18px]" aria-hidden />
              {unread > 0 ? <span className="absolute -right-1 -top-1 size-1.5 rounded-full bg-accent" /> : null}
            </span>
            Menu
          </button>
        </div>
      </nav>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Semua menu">
          <button
            type="button"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setOpen(false)}
            aria-label="Tutup menu"
          />
          <div className="absolute inset-y-0 right-0 flex w-[86%] max-w-sm flex-col bg-surface shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <Brand />
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-muted hover:bg-card-soft hover:text-foreground"
                aria-label="Tutup"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-4">
              {NAV_GROUPS.map((group) => (
                <div key={group.title} className="mb-5">
                  <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-dim">
                    {group.title}
                  </p>
                  {group.items.map((item) => {
                    const active = isActivePath(pathname, item.href);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setOpen(false)}
                        className={cn(
                          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
                          active ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-card-soft",
                        )}
                      >
                        <Icon className="size-4" aria-hidden />
                        {item.label}
                        {item.href === "/notifications" && unread > 0 ? (
                          <span className="ml-auto rounded-full bg-accent px-1.5 text-[10px] font-semibold text-[#04120c]">
                            {unread > 9 ? "9+" : unread}
                          </span>
                        ) : null}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
