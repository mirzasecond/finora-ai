import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { currentMonth, parseMonthKey, shiftMonth } from "@/lib/time";
import { cn } from "@/lib/utils";

export function MonthSwitcher({
  monthKey,
  basePath,
  allowFuture = false,
}: {
  monthKey: string;
  basePath: string;
  allowFuture?: boolean;
}) {
  const range = parseMonthKey(monthKey);
  const prev = shiftMonth(range, -1);
  const next = shiftMonth(range, 1);
  const now = currentMonth();
  const nextDisabled = !allowFuture && next.key > now.key;

  return (
    <div className="flex items-center gap-0.5 rounded-xl border border-border bg-card p-1">
      <Link
        href={`${basePath}?month=${prev.key}`}
        className="rounded-lg p-1.5 text-muted transition-colors hover:bg-card-soft hover:text-foreground"
        aria-label="Bulan sebelumnya"
      >
        <ChevronLeft className="size-4" />
      </Link>
      <span className="min-w-32 px-1 text-center text-xs font-medium capitalize text-foreground">{range.label}</span>
      <Link
        href={`${basePath}?month=${next.key}`}
        aria-disabled={nextDisabled}
        tabIndex={nextDisabled ? -1 : 0}
        className={cn(
          "rounded-lg p-1.5 text-muted transition-colors hover:bg-card-soft hover:text-foreground",
          nextDisabled && "pointer-events-none opacity-40",
        )}
        aria-label="Bulan berikutnya"
      >
        <ChevronRight className="size-4" />
      </Link>
    </div>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-0.5">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
        {description ? <p className="text-[11px] text-muted">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}
