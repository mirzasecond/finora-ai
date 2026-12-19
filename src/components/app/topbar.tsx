"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, LogOut, Settings, UserRound } from "lucide-react";

import { ThemeToggle } from "@/components/app/theme-toggle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth-client";
import { initials } from "@/lib/utils";

export function Topbar({ name, email, unread }: { name: string; email: string; unread: number }) {
  const router = useRouter();

  const handleLogout = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-md md:px-6">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="hidden items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 sm:flex">
          <span className="size-1.5 rounded-full bg-accent" aria-hidden />
          Data tersimpan di PostgreSQL
        </span>
        <span className="sm:hidden font-medium text-foreground">FINORA AI</span>
      </div>

      <div className="flex items-center gap-2">
        <Link
          href="/notifications"
          className="relative flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted transition-colors hover:border-border-strong hover:text-foreground"
          aria-label={`Notifikasi${unread ? `, ${unread} belum dibaca` : ""}`}
        >
          <Bell className="size-4" aria-hidden />
          {unread > 0 ? (
            <span className="absolute -right-1 -top-1 flex min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold text-[#04120c]">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Link>

        <ThemeToggle />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-2 rounded-lg border border-border bg-card py-1 pl-1 pr-2.5 text-left transition-colors hover:border-border-strong"
              aria-label="Menu pengguna"
            >
              <span className="flex size-7 items-center justify-center rounded-md bg-accent-soft text-[11px] font-semibold text-accent">
                {initials(name)}
              </span>
              <span className="hidden max-w-28 truncate text-xs font-medium sm:block">{name}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel>
              <span className="block truncate text-[11px] normal-case tracking-normal text-foreground">{name}</span>
              <span className="block truncate text-[10px] normal-case tracking-normal text-muted-dim">{email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/settings">
                <UserRound className="size-3.5" aria-hidden />
                Profil & akun
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings#preferensi">
                <Settings className="size-3.5" aria-hidden />
                Preferensi
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={handleLogout}>
              <LogOut className="size-3.5" aria-hidden />
              Keluar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

export function LogoutButton() {
  const router = useRouter();
  return (
    <Button
      variant="outline"
      onClick={async () => {
        await signOut();
        router.push("/login");
      }}
    >
      Keluar
    </Button>
  );
}
