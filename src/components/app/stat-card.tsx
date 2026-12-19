import { ArrowDownRight, ArrowUpRight } from "lucide-react";

import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  hint,
  delta,
  tone = "default",
  icon,
}: {
  label: string;
  value: string;
  hint?: string;
  delta?: { value: number; label: string } | null;
  tone?: "default" | "positive" | "negative" | "warning";
  icon?: React.ReactNode;
}) {
  const accent =
    tone === "positive" ? "text-accent" : tone === "negative" ? "text-danger" : tone === "warning" ? "text-warning" : "text-foreground";

  return (
    <div className="card-surface relative overflow-hidden p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          <p className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-soft">{label}</p>
          <p className={`text-xl font-semibold tracking-tight tabular sm:text-2xl ${accent}`}>{value}</p>
          {hint ? <p className="text-[11px] text-muted">{hint}</p> : null}
        </div>
        {icon ? (
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">{icon}</span>
        ) : null}
      </div>
      {delta ? (
        <div className="mt-3 flex items-center gap-1 text-[11px]">
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-medium tabular",
              delta.value >= 0 ? "bg-accent-soft text-accent" : "bg-danger-soft text-danger",
            )}
          >
            {delta.value >= 0 ? <ArrowUpRight className="size-3" aria-hidden /> : <ArrowDownRight className="size-3" aria-hidden />}
            {Math.abs(delta.value).toFixed(0)}%
          </span>
          <span className="text-muted">{delta.label}</span>
        </div>
      ) : null}
    </div>
  );
}

export function MiniStat({ label, value, tone = "default" }: { label: string; value: string; tone?: "default" | "positive" | "negative" }) {
  return (
    <div className="rounded-xl border border-border bg-card-soft px-3 py-2.5">
      <p className="text-[10px] uppercase tracking-[0.1em] text-muted-dim">{label}</p>
      <p
        className={cn(
          "mt-1 text-sm font-semibold tabular",
          tone === "positive" ? "text-accent" : tone === "negative" ? "text-danger" : "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}
