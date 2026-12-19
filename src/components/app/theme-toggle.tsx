"use client";

import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  const apply = (next: "light" | "dark" | "system") => {
    setTheme(next);
    void fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => undefined);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex size-9 items-center justify-center rounded-lg border border-border bg-card text-muted transition-colors hover:border-border-strong hover:text-foreground"
          aria-label="Ubah tema"
        >
          <Sun className="size-4 dark:hidden" aria-hidden />
          <Moon className="hidden size-4 dark:block" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Tampilan</DropdownMenuLabel>
        {[
          { key: "dark", label: "Gelap", icon: Moon },
          { key: "light", label: "Terang", icon: Sun },
          { key: "system", label: "Ikuti sistem", icon: Monitor },
        ].map((option) => (
          <DropdownMenuItem
            key={option.key}
            onSelect={() => apply(option.key as "dark" | "light" | "system")}
            className={cn(theme === option.key && "text-accent")}
          >
            <option.icon className="size-3.5" aria-hidden />
            {option.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
