import { formatIDR } from "@/lib/money";
import { cn } from "@/lib/utils";

export function Money({
  value,
  className,
  showSign = false,
  type,
}: {
  value: number | string | null | undefined;
  className?: string;
  showSign?: boolean;
  type?: "income" | "expense" | "transfer";
}) {
  const numeric = typeof value === "string" ? Number(value) : (value ?? 0);
  const sign = showSign ? (numeric > 0 ? "+" : numeric < 0 ? "−" : "") : "";
  const tone =
    type === "income" ? "text-accent" : type === "expense" ? "text-foreground" : type === "transfer" ? "text-info" : undefined;

  return (
    <span className={cn("tabular", tone, className)}>
      {sign}
      {formatIDR(Math.abs(numeric))}
    </span>
  );
}
