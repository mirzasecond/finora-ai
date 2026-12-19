"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCompactIDR, formatIDR } from "@/lib/money";

const axisStyle = { fontSize: 10, fill: "var(--muted)" } as const;

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; dataKey?: string }>;
  label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-2.5 py-2 text-[11px] shadow-xl">
      {label ? <p className="mb-1 font-medium text-foreground">{label}</p> : null}
      {payload.map((entry) => (
        <p key={String(entry.dataKey)} className="flex items-center gap-1.5 tabular text-muted">
          <span className="size-1.5 rounded-full" style={{ background: entry.color }} aria-hidden />
          {entry.name}: <span className="font-medium text-foreground">{formatIDR(entry.value ?? 0)}</span>
        </p>
      ))}
    </div>
  );
}

export function CashflowChart({ data }: { data: Array<{ label: string; income: number; expense: number }> }) {
  return (
    <div className="h-[248px] w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={2} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisStyle} />
          <YAxis tickLine={false} axisLine={false} tick={axisStyle} tickFormatter={(value) => formatCompactIDR(value)} width={64} />
          <Tooltip content={<ChartTooltip />} cursor={{ fill: "var(--border)", opacity: 0.25 }} />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 11, color: "var(--muted)", paddingTop: 8 }}
          />
          <Bar dataKey="income" name="Pemasukan" fill="var(--accent)" radius={[5, 5, 0, 0]} maxBarSize={26} />
          <Bar dataKey="expense" fill="var(--danger)" opacity={0.85} radius={[5, 5, 0, 0]} maxBarSize={26} name="Pengeluaran" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ExpenseDonut({
  data,
  total,
}: {
  data: Array<{ name: string; total: number; color: string; share: number }>;
  total?: number;
}) {
  const sum = total ?? data.reduce((acc, entry) => acc + entry.total, 0);
  const radius = 68;
  const stroke = 22;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex h-[248px] w-full items-center justify-center">
      <div className="relative">
        <svg viewBox="0 0 180 180" className="size-[200px] -rotate-90">
          <circle cx="90" cy="90" r={radius} fill="none" stroke="var(--border)" strokeWidth={stroke} />
          {sum > 0
            ? data.map((entry) => {
                const length = (entry.total / sum) * circumference;
                const dash = `${Math.max(length - 2, 0)} ${circumference - Math.max(length - 2, 0)}`;
                const element = (
                  <circle
                    key={entry.name}
                    cx="90"
                    cy="90"
                    r={radius}
                    fill="none"
                    stroke={entry.color}
                    strokeWidth={stroke}
                    strokeDasharray={dash}
                    strokeDashoffset={-offset}
                    strokeLinecap="butt"
                  >
                    <title>{`${entry.name}: ${formatIDR(entry.total)} (${entry.share}%)`}</title>
                  </circle>
                );
                offset += length;
                return element;
              })
            : null}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] uppercase tracking-[0.12em] text-muted-dim">Total</span>
          <span className="text-sm font-semibold tabular text-foreground">{formatCompactIDR(sum)}</span>
        </div>
      </div>
    </div>
  );
}

export function DailySpendChart({ data }: { data: Array<{ day: string; expense: number }> }) {
  return (
    <div className="h-[220px] w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: -18, bottom: 0 }}>
          <defs>
            <linearGradient id="spendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={false}
            tick={axisStyle}
            tickFormatter={(value: string) => String(Number(value.slice(8, 10)))}
            interval={4}
          />
          <YAxis tickLine={false} axisLine={false} tick={axisStyle} tickFormatter={(value) => formatCompactIDR(value)} width={64} />
          <Tooltip content={<ChartTooltip />} />
          <Area
            type="monotone"
            dataKey="expense"
            name="Pengeluaran"
            stroke="var(--accent)"
            strokeWidth={2}
            fill="url(#spendFill)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({ data }: { data: Array<{ label: string; income: number; expense: number }> }) {
  return (
    <div className="h-[260px] w-full min-w-0 overflow-hidden">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 3" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={axisStyle} />
          <YAxis tickLine={false} axisLine={false} tick={axisStyle} tickFormatter={(value) => formatCompactIDR(value)} width={64} />
          <Tooltip content={<ChartTooltip />} />
          <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, color: "var(--muted)", paddingTop: 8 }} />
          <Line
            type="monotone"
            dataKey="income"
            name="Pemasukan"
            stroke="var(--accent)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--accent)", strokeWidth: 0 }}
          />
          <Line
            type="monotone"
            dataKey="expense"
            name="Pengeluaran"
            stroke="var(--danger)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--danger)", strokeWidth: 0 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ScoreGauge({ score }: { score: number | null }) {
  const value = score ?? 0;
  const radius = 62;
  const circumference = Math.PI * radius;
  const progress = Math.min(Math.max(value, 0), 100) / 100;
  const color = score === null ? "var(--muted)" : value >= 70 ? "var(--accent)" : value >= 55 ? "var(--warning)" : "var(--danger)";

  return (
    <div className="relative flex h-[150px] w-[180px] items-end justify-center">
      <svg viewBox="0 0 160 90" className="absolute inset-x-0 bottom-0 mx-auto w-[180px]">
        <path
          d="M18 78a62 62 0 0 1 124 0"
          fill="none"
          stroke="var(--border)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M18 78a62 62 0 0 1 124 0"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${circumference * progress} ${circumference}`}
        />
      </svg>
      <div className="relative mb-1 text-center">
        <p className="tabular text-3xl font-semibold leading-none text-foreground">{score === null ? "—" : score}</p>
        <p className="mt-1 text-[10px] uppercase tracking-[0.16em] text-muted-dim">dari 100</p>
      </div>
    </div>
  );
}
