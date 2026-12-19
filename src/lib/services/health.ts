import "server-only";

import { sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { getBudgetsWithSpent, getPeriodSummary } from "@/lib/services/analytics";
import { currentMonth, daysInMonth, isoDay, recentMonths } from "@/lib/time";
import { money } from "@/lib/money";

export type HealthComponent = {
  key: string;
  label: string;
  score: number;
  weight: number;
  detail: string;
};

export type FinancialHealth = {
  score: number | null;
  grade: string;
  insufficient: boolean;
  dataMonths: number;
  components: HealthComponent[];
  strengths: string[];
  weaknesses: string[];
  recommendations: string[];
  metrics: {
    savingsRate: number;
    expenseRatio: number;
    budgetAdherence: number;
    cashFlowStability: number;
    emergencyMonths: number;
    avgMonthlyExpense: number;
  };
};

export async function getFinancialHealth(userId: string, timezone = "Asia/Jakarta"): Promise<FinancialHealth> {
  const months = recentMonths(4, timezone); // 3 completed months + current
  const completed = months.slice(0, 3);

  const summaries = await Promise.all(completed.map((m) => getPeriodSummary(userId, m.start, m.end)));
  const monthsWithData = summaries.filter((summary) => summary.income > 0 || summary.expense > 0);
  const dataMonths = monthsWithData.length;
  const totalIncome = monthsWithData.reduce((acc, s) => acc + s.income, 0);
  const totalExpense = monthsWithData.reduce((acc, s) => acc + s.expense, 0);
  const avgMonthlyExpense = dataMonths > 0 ? totalExpense / dataMonths : 0;

  const savingsRate = totalIncome > 0 ? (totalIncome - totalExpense) / totalIncome : 0;
  const expenseRatio = totalIncome > 0 ? totalExpense / totalIncome : 0;

  const budgets = await getBudgetsWithSpent(userId, currentMonth(timezone));
  const budgetAdherence =
    budgets.length === 0
      ? 0
      : budgets.reduce((acc, budget) => {
          const usage = budget.amount > 0 ? budget.spent / budget.amount : 0;
          return acc + Math.max(0, Math.min(1, 1 - Math.max(0, usage - 1) * 0.5));
        }, 0) / budgets.length;

  const nets = monthsWithData.map((summary) => summary.income - summary.expense);
  const avgNet = nets.length ? nets.reduce((a, b) => a + b, 0) / nets.length : 0;
  const variance = nets.length > 1 ? nets.reduce((acc, net) => acc + (net - avgNet) ** 2, 0) / nets.length : 0;
  const stdev = Math.sqrt(variance);
  const cashFlowStability = avgNet > 0 ? Math.max(0, Math.min(1, 1 - stdev / (avgNet * 2))) : 0;

  const savingsResult = await db.execute(sql`
    select coalesce(sum(balance), 0)::text as savings from (
      select w.opening_balance + coalesce(sum(case
        when t.type = 'income' and t.wallet_id = w.id then t.amount
        when t.type = 'expense' and t.wallet_id = w.id then -t.amount
        when t.type = 'transfer' and t.wallet_id = w.id then -t.amount
        when t.type = 'transfer' and t.transfer_wallet_id = w.id then t.amount
        else 0 end), 0) as balance
      from wallets w
      left join transactions t on t.user_id = w.user_id and (t.wallet_id = w.id or t.transfer_wallet_id = w.id)
      where w.user_id = ${userId}::uuid and w.type = 'savings'
      group by w.id
    ) as wallet_balances
  `);
  const savings = String((savingsResult.rows[0] as Record<string, unknown> | undefined)?.savings ?? "0");
  const emergencyMonths = avgMonthlyExpense > 0 ? Number(savings) / avgMonthlyExpense : 0;
  const savingsFloat = money(savings).toNumber();

  const components: HealthComponent[] = [
    {
      key: "savings_rate",
      label: "Rasio tabungan",
      weight: 30,
      score: clamp01((savingsRate + 0.05) / 0.35) * 30,
      detail: `${(savingsRate * 100).toFixed(1)}% dari pemasukan tersisa setelah pengeluaran (3 bulan terakhir).`,
    },
    {
      key: "expense_ratio",
      label: "Rasio pengeluaran",
      weight: 20,
      score: clamp01((1.05 - expenseRatio) / 0.55) * 20,
      detail: `Pengeluaran setara ${(expenseRatio * 100).toFixed(1)}% dari pemasukan.`,
    },
    {
      key: "budget_adherence",
      label: "Kepatuhan anggaran",
      weight: 20,
      score: budgetAdherence * 20,
      detail: budgets.length ? `${budgets.filter((b) => b.progress <= 100).length} dari ${budgets.length} anggaran masih terkendali.` : "Belum ada anggaran bulan ini.",
    },
    {
      key: "cash_flow",
      label: "Stabilitas arus kas",
      weight: 15,
      score: cashFlowStability * 15,
      detail: dataMonths > 1 ? `Arus kas bersih rata-rata ${formatSigned(avgNet)} per bulan.` : "Butuh minimal 2 bulan data.",
    },
    {
      key: "emergency_fund",
      label: "Dana darurat",
      weight: 15,
      score: clamp01(emergencyMonths / 6) * 15,
      detail: `Dana tersimpan di dompet tabungan: Rp${Math.round(savingsFloat).toLocaleString("id-ID")} (${emergencyMonths.toFixed(1)} bulan pengeluaran).`,
    },
  ];

  const insufficient = dataMonths < 1 || totalIncome === 0;
  if (insufficient) {
    return {
      score: null,
      grade: "Belum cukup data",
      insufficient: true,
      dataMonths,
      components: [],
      strengths: [],
      weaknesses: [],
      recommendations: [
        "Tambahkan minimal satu transaksi pemasukan dan pengeluaran bulan ini.",
        "Catat transaksi selama satu bulan penuh agar skor dapat dihitung secara adil.",
      ],
      metrics: {
        savingsRate: 0,
        expenseRatio: 0,
        budgetAdherence: 0,
        cashFlowStability: 0,
        emergencyMonths: 0,
        avgMonthlyExpense,
      },
    };
  }

  const score = Math.round(components.reduce((acc, component) => acc + component.score, 0));
  const grade = score >= 85 ? "Sangat sehat" : score >= 70 ? "Sehat" : score >= 55 ? "Cukup" : score >= 40 ? "Perlu perhatian" : "Berisiko";

  const strengths: string[] = [];
  const weaknesses: string[] = [];
  const recommendations: string[] = [];

  if (savingsRate >= 0.2) strengths.push(`Kamu menyisihkan ${(savingsRate * 100).toFixed(1)}% dari pemasukan — di atas target 20%.`);
  else weaknesses.push(`Rasio tabungan ${(savingsRate * 100).toFixed(1)}% masih di bawah 20%.`);
  if (savingsRate < 0.2) recommendations.push("Targetkan menyisihkan minimal 20% pemasukan sebelum belanja non-esensial.");

  if (expenseRatio <= 0.7) strengths.push("Pengeluaran masih jauh di bawah pemasukan.");
  else if (expenseRatio > 0.9) {
    weaknesses.push("Pengeluaran hampir menyamai pemasukan.");
    recommendations.push("Tinjau 3 kategori pengeluaran terbesar dan tetapkan batas bulanan.");
  }

  if (budgets.length && budgetAdherence >= 0.8) strengths.push("Sebagian besar anggaran bulan ini masih terkendali.");
  if (budgets.some((budget) => budget.progress > 100)) {
    weaknesses.push("Ada anggaran yang sudah terlampaui bulan ini.");
    recommendations.push("Sesuaikan anggaran yang terlampaui atau tunda pengeluaran non-esensial.");
  }
  if (!budgets.length) recommendations.push("Buat anggaran per kategori agar pengeluaran lebih terkendali.");

  if (emergencyMonths < 3) {
    weaknesses.push(`Dana darurat baru ${emergencyMonths.toFixed(1)} bulan pengeluaran (target 3-6 bulan).`);
    recommendations.push("Sisihkan dana darurat hingga mencapai 3-6 kali pengeluaran bulanan.");
  } else {
    strengths.push(`Dana darurat setara ${emergencyMonths.toFixed(1)} bulan pengeluaran.`);
  }

  if (dataMonths < 2) recommendations.push("Skor akan lebih akurat setelah dua bulan data terkumpul.");

  return {
    score,
    grade,
    insufficient: false,
    dataMonths,
    components,
    strengths,
    weaknesses,
    recommendations,
    metrics: {
      savingsRate: Math.round(savingsRate * 1000) / 10,
      expenseRatio: Math.round(expenseRatio * 1000) / 10,
      budgetAdherence: Math.round(budgetAdherence * 1000) / 10,
      cashFlowStability: Math.round(cashFlowStability * 1000) / 10,
      emergencyMonths: Math.round(emergencyMonths * 10) / 10,
      avgMonthlyExpense,
    },
  };
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function formatSigned(value: number): string {
  return `${value >= 0 ? "" : "-"}Rp${Math.abs(Math.round(value)).toLocaleString("id-ID")}`;
}

export async function healthSummaryForDashboard(userId: string, timezone = "Asia/Jakarta") {
  const health = await getFinancialHealth(userId, timezone);
  return { score: health.score, grade: health.grade, insufficient: health.insufficient };
}

export function scoreTone(score: number | null) {
  if (score === null) return "muted" as const;
  if (score >= 70) return "positive" as const;
  if (score >= 55) return "warning" as const;
  return "critical" as const;
}

export { isoDay, daysInMonth };
