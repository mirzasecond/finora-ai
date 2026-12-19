import { cn } from "@/lib/utils";

export function Progress({
  value,
  tone = "accent",
  className,
  height = "h-2",
}: {
  value: number;
  tone?: "accent" | "warning" | "danger";
  className?: string;
  height?: string;
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const color = tone === "danger" ? "bg-danger" : tone === "warning" ? "bg-warning" : "bg-accent";
  return (
    <div
      className={cn("w-full overflow-hidden rounded-full bg-border", height, className)}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500", color)}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
