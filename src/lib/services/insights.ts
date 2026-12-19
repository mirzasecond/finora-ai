import "server-only";

import { formatIDR } from "@/lib/money";
import { daysInMonth, isoDay, type MonthRange } from "@/lib/time";
import {
  getBudgetsWithSpent,
  getExpenseByCategory,
  getLargestExpense,
  getPeriodSummary,
} from "@/lib/services/analytics";
import { upcomingBills } from "@/lib/services/recurring";

export type Insight = {
  id: string;
  tone: "positive" | "warning" | "critical" | "neutral";
  title: string;
  message: string;
  href?: string;
};

/**
 * Deterministic, database-backed insights. Every number comes from SQL —
 * the AI layer only rephrases them.
 */
export async function generateInsights(
  userId: string,
  range: MonthRange,
  timezone: string,
): Promise<Insight[]> {
  const [summary, previous, categories, previousCategories, budgets, largest, bills] = await Promise.all([
    getPeriodSummary(userId, range.start, range.end),
    getPeriodSummary(userId, range.prevStart, range.prevEnd),
    getExpenseByCategory(userId, range.start, range.end),
    getExpenseByCategory(userId, range.prevStart, range.prevEnd),
    getBudgetsWithSpent(userId, range),
    getLargestExpense(userId, range.start, range.end),
    upcomingBills(userId, 14),
  ]);

  const insights: Insight[] = [];
  const totalDays = daysInMonth(range);
  const todayKey = isoDay(new Date(), timezone);
  const isCurrentMonth = todayKey.startsWith(range.key);
  const daysElapsed = isCurrentMonth ? Number(todayKey.slice(8, 10)) : totalDays;
  const averageDaily = summary.expense / Math.max(daysElapsed, 1);

  if (summary.expense === 0 && summary.income === 0) {
    return [
      {
        id: "empty",
        tone: "neutral",
        title: "Belum ada data bulan ini",
        message: "Catat transaksi pertama atau pindai struk agar FINORA AI bisa memberi analisis.",
        href: "/scan",
      },
    ];
  }

  const top = categories[0];
  if (top) {
    insights.push({
      id: "top-category",
      tone: "neutral",
      title: `Pengeluaran terbesar: ${top.name}`,
      message: `Pengeluaran ${top.name} mencapai ${formatIDR(top.total)} bulan ini (${top.share}% dari total pengeluaran).`,
      href: "/reports",
    });
  }

  const transport = categories.find((category) => /transport/i.test(category.name));
  const previousTransport = previousCategories.find((category) => /transport/i.test(category.name));
  if (transport && previousTransport && previousTransport.total > 0) {
    const change = ((transport.total - previousTransport.total) / previousTransport.total) * 100;
    if (Math.abs(change) >= 5) {
      insights.push({
        id: "transport-change",
        tone: change > 0 ? "warning" : "positive",
        title: `Transportasi ${change > 0 ? "naik" : "turun"} ${Math.abs(change).toFixed(0)}%`,
        message: `Pengeluaran transportasi ${change > 0 ? "meningkat" : "menurun"} dibanding bulan sebelumnya (${formatIDR(previousTransport.total)} → ${formatIDR(transport.total)}).`,
        href: "/reports",
      });
    }
  }

  insights.push({
    id: "daily-average",
    tone: "neutral",
    title: "Rata-rata pengeluaran harian",
    message: `Rata-rata pengeluaran harianmu ${formatIDR(averageDaily)} berdasarkan ${daysElapsed} hari berjalan bulan ini.`,
    href: "/reports",
  });

  const exceeded = budgets.filter((budget) => budget.progress >= 100);
  const nearLimit = budgets.filter((budget) => budget.progress >= 70 && budget.progress < 100);
  if (exceeded.length) {
    insights.push({
      id: "budget-exceeded",
      tone: "critical",
      title: `${exceeded.length} anggaran terlampaui`,
      message: `${exceeded.map((budget) => budget.categoryName).join(", ")} melewati batas anggaran bulan ini.`,
      href: "/budgets",
    });
  } else if (nearLimit.length) {
    insights.push({
      id: "budget-warning",
      tone: "warning",
      title: "Anggaran hampir habis",
      message: `${nearLimit[0].categoryName} sudah terpakai ${nearLimit[0].progress}% (${formatIDR(nearLimit[0].spent)} dari ${formatIDR(nearLimit[0].amount)}).`,
      href: "/budgets",
    });
  }

  if (summary.income > 0) {
    const savingsRate = ((summary.income - summary.expense) / summary.income) * 100;
    insights.push({
      id: "savings-rate",
      tone: savingsRate >= 20 ? "positive" : savingsRate >= 0 ? "warning" : "critical",
      title: `Rasio tabungan ${savingsRate.toFixed(1)}%`,
      message:
        savingsRate >= 20
          ? `Kamu menyisihkan ${formatIDR(summary.net)} dari pemasukan bulan ini. Pertahankan!`
          : savingsRate >= 0
            ? `Sisa ${formatIDR(summary.net)} dari pemasukan. Target ideal minimal 20%.`
            : `Pengeluaran melebihi pemasukan sebesar ${formatIDR(Math.abs(summary.net))} bulan ini.`,
      href: "/health",
    });
  }

  if (largest) {
    insights.push({
      id: "largest",
      tone: "neutral",
      title: "Transaksi terbesar",
      message: `Pengeluaran terbesar ${formatIDR(largest.amount)}${largest.merchant ? ` di ${largest.merchant}` : ""}.`,
      href: "/transactions?sort=amount_desc",
    });
  }

  if (bills.length) {
    const totalBills = bills.reduce((acc, bill) => acc + bill.amount, 0);
    insights.push({
      id: "bills",
      tone: "warning",
      title: `${bills.length} tagihan mendatang`,
      message: `Total ${formatIDR(totalBills)} tagihan berulang jatuh tempo dalam 14 hari (${bills[0].name} terdekat).`,
      href: "/recurring",
    });
  }

  if (previous.expense > 0) {
    const change = ((summary.expense - previous.expense) / previous.expense) * 100;
    insights.push({
      id: "expense-change",
      tone: change > 10 ? "warning" : change < -10 ? "positive" : "neutral",
      title: `Pengeluaran ${change >= 0 ? "naik" : "turun"} ${Math.abs(change).toFixed(0)}%`,
      message: `Dibanding ${range.prevKey}, pengeluaran ${change >= 0 ? "lebih tinggi" : "lebih rendah"} ${formatIDR(Math.abs(summary.expense - previous.expense))}.`,
      href: "/reports",
    });
  }

  return insights.slice(0, 6);
}
