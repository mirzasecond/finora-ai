import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { narrateFinancialAnswer } from "@/lib/ai/openai";
import { isAiConfigured } from "@/lib/env";
import { notFound } from "@/lib/errors";
import { formatIDR } from "@/lib/money";
import { currentMonth, daysInMonth, formatDateTimeID, isoDay, recentMonths } from "@/lib/time";
import {
  getBudgetsWithSpent,
  getExpenseByCategory,
  getLargestExpense,
  getPeriodSummary,
} from "@/lib/services/analytics";
import { debtSummary } from "@/lib/services/debts";
import { listGoals } from "@/lib/services/goals";
import { getFinancialHealth } from "@/lib/services/health";
import { upcomingBills } from "@/lib/services/recurring";
import { getTotalBalance, listWalletsWithBalance } from "@/lib/services/wallets";

export type AssistantIntent =
  | "monthly_expense"
  | "monthly_income"
  | "top_category"
  | "weekly_expense"
  | "daily_average"
  | "compare_months"
  | "safe_to_spend"
  | "trend"
  | "savings_target"
  | "largest_expense"
  | "balance"
  | "budgets"
  | "debts"
  | "goals"
  | "health"
  | "overview";

export function classifyIntent(message: string): AssistantIntent {
  const text = message.toLowerCase();

  if (/(aman|boleh dipakai|sisa uang|sampai akhir bulan|sisa budget|sampai gajian)/.test(text)) return "safe_to_spend";
  if (/(kapan|tanggal).*(terbesar|paling besar)|pengeluaran terbesar/.test(text)) return "largest_expense";
  if (/(kategori|paling boros|paling besar|boros)/.test(text)) return "top_category";
  if (/(banding|dibanding|bulan lalu|bulan sebelumnya|vs )/.test(text)) return "compare_months";
  if (/(naik|meningkat|turun|tren|trennya)/.test(text)) return "trend";
  if (/(rata-rata|per hari|harian|daily)/.test(text)) return "daily_average";
  if (/(minggu ini|mingguan|7 hari|seminggu)/.test(text)) return "weekly_expense";
  if (/(tabung|target|menabung|realistis)/.test(text)) return "savings_target";
  if (/(pemasukan|pendapatan|income|gaji|penghasilan)/.test(text)) return "monthly_income";
  if (/(pengeluaran|belanja|belanja|spending|habis)/.test(text)) return "monthly_expense";
  if (/(saldo|saldo total|dompet|rekening)/.test(text)) return "balance";
  if (/(anggaran|budget|budgeting)/.test(text)) return "budgets";
  if (/(utang|piutang|hutang)/.test(text)) return "debts";
  if (/(goal|goal tabungan|goal tabungan|goal)/.test(text)) return "goals";
  if (/(skor|kesehatan|health|skor kesehatan)/.test(text)) return "health";
  return "overview";
}

export type FinancialFacts = {
  monthLabel: string;
  monthKey: string;
  daysElapsed: number;
  daysTotal: number;
  income: number;
  expense: number;
  net: number;
  previousLabel?: string;
  previousExpense: number;
  previousIncome: number;
  categories: { name: string; total: number; share: number }[];
  weeklyExpense: number;
  weekStart: string;
  dailyAverage: number;
  totalBalance: number;
  walletCount: number;
  budgets: { name: string; amount: number; spent: number; progress: number }[];
  budgetTotal: number;
  budgetSpent: number;
  largest: { amount: number; merchant: string | null; occurredAt: Date } | null;
  upcomingBills: { name: string; amount: number; dueDate: string; daysUntilDue: number }[];
  upcomingBillsTotal: number;
  goals: { name: string; target: number; saved: number; progress: number; requiredPerMonth: number | null }[];
  debt: { totalPayable: number; totalReceivable: number };
  healthScore: number | null;
  transactionCount: number;
};

export async function gatherFinancialFacts(userId: string, timezone = "Asia/Jakarta"): Promise<FinancialFacts> {
  const range = currentMonth(timezone);
  const today = isoDay(new Date(), timezone);
  const isCurrent = today.startsWith(range.key);
  const daysElapsed = isCurrent ? Number(today.slice(8, 10)) : daysInMonth(range);

  const weekStartDate = startOfWeek(new Date(), timezone);
  const [summary, previous, categories, budgets, largest, bills, goals, debt, balance, wallets, health] =
    await Promise.all([
      getPeriodSummary(userId, range.start, range.end),
      getPeriodSummary(userId, range.prevStart, range.prevEnd),
      getExpenseByCategory(userId, range.start, range.end),
      getBudgetsWithSpent(userId, range),
      getLargestExpense(userId, range.start, range.end),
      upcomingBills(userId, 30),
      listGoals(userId),
      debtSummary(userId),
      getTotalBalance(userId),
      listWalletsWithBalance(userId),
      getFinancialHealth(userId, timezone),
    ]);

  const weekSummary = await getPeriodSummary(
    userId,
    new Date(`${weekStartDate}T00:00:00+07:00`),
    new Date(),
  );

  return {
    monthLabel: range.label,
    monthKey: range.key,
    daysElapsed,
    daysTotal: daysInMonth(range),
    income: summary.income,
    expense: summary.expense,
    net: summary.net,
    previousLabel: recentMonths(2, timezone)[0].label,
    previousExpense: previous.expense,
    previousIncome: previous.income,
    categories: categories.slice(0, 5).map((category) => ({ name: category.name, total: category.total, share: category.share })),
    weeklyExpense: weekSummary.expense,
    weekStart: weekStartDate,
    dailyAverage: summary.expense / Math.max(daysElapsed, 1),
    totalBalance: balance,
    walletCount: wallets.filter((wallet) => !wallet.isArchived).length,
    budgets: budgets.map((budget) => ({
      name: budget.categoryName,
      amount: budget.amount,
      spent: budget.spent,
      progress: budget.progress,
    })),
    budgetTotal: budgets.reduce((acc, budget) => acc + budget.amount, 0),
    budgetSpent: budgets.reduce((acc, budget) => acc + budget.spent, 0),
    largest,
    upcomingBills: bills.map((bill) => ({
      name: bill.name,
      amount: bill.amount,
      dueDate: bill.nextDueDate,
      daysUntilDue: bill.daysUntilDue,
    })),
    upcomingBillsTotal: bills.reduce((acc, bill) => acc + bill.amount, 0),
    goals: goals.map((goal) => ({
      name: goal.name,
      target: goal.targetAmount,
      saved: goal.saved,
      progress: goal.progress,
      requiredPerMonth: goal.requiredPerMonth,
    })),
    debt,
    healthScore: health.score,
    transactionCount: summary.transactionCount,
  };
}

/** Deterministic answer used when no LLM is configured, and as the LLM's ground truth. */
export function buildDeterministicAnswer(intent: AssistantIntent, facts: FinancialFacts): string {
  const top = facts.categories[0];

  switch (intent) {
    case "monthly_expense":
      return facts.transactionCount === 0
        ? `Belum ada transaksi tercatat di ${facts.monthLabel}.`
        : `Total pengeluaranmu ${facts.monthLabel} adalah ${formatIDR(facts.expense)} dari ${facts.transactionCount} transaksi. Rata-rata harian ${formatIDR(facts.dailyAverage)}.`;
    case "monthly_income":
      return facts.income === 0
        ? `Belum ada pemasukan tercatat di ${facts.monthLabel}.`
        : `Total pemasukanmu ${facts.monthLabel} adalah ${formatIDR(facts.income)}, dengan arus kas bersih ${formatIDR(facts.net)}.`;
    case "top_category":
      return top
        ? `Kategori pengeluaran terbesar ${facts.monthLabel} adalah ${top.name} sebesar ${formatIDR(top.total)} (${top.share}% dari total pengeluaran).`
        : `Belum ada pengeluaran tercatat di ${facts.monthLabel}.`;
    case "weekly_expense":
      return `Pengeluaranmu minggu ini (mulai ${facts.weekStart}) sebesar ${formatIDR(facts.weeklyExpense)}.`;
    case "daily_average":
      return `Rata-rata pengeluaran harianmu ${formatIDR(facts.dailyAverage)}, dihitung dari total ${formatIDR(facts.expense)} selama ${facts.daysElapsed} hari di ${facts.monthLabel}.`;
    case "compare_months": {
      if (facts.previousExpense === 0) return `Belum ada data pengeluaran ${facts.previousLabel} untuk dibandingkan.`;
      const diff = facts.expense - facts.previousExpense;
      const pct = (diff / facts.previousExpense) * 100;
      return `Pengeluaran ${facts.monthLabel} ${formatIDR(facts.expense)} dibanding ${facts.previousLabel} ${formatIDR(facts.previousExpense)} — ${diff >= 0 ? "naik" : "turun"} ${Math.abs(pct).toFixed(1)}% (${formatIDR(Math.abs(diff))}).`;
    }
    case "safe_to_spend": {
      const safe = Math.max(facts.net - facts.upcomingBillsTotal, 0);
      return `Berdasarkan transaksi tercatat, sisa arus kas bersih ${facts.monthLabel} adalah ${formatIDR(facts.net)}. Setelah memperhitungkan ${formatIDR(facts.upcomingBillsTotal)} tagihan mendatang, dana yang relatif aman digunakan sampai akhir bulan sekitar ${formatIDR(safe)}.`;
    }
    case "trend": {
      const change = facts.previousExpense > 0 ? ((facts.expense - facts.previousExpense) / facts.previousExpense) * 100 : null;
      if (change === null) return `Belum cukup data bulan sebelumnya untuk melihat tren. Pengeluaran bulan ini ${formatIDR(facts.expense)}.`;
      return `Pengeluaran bulan ini ${change >= 0 ? "meningkat" : "menurun"} ${Math.abs(change).toFixed(1)}% dibanding ${facts.previousLabel}.`;
    }
    case "savings_target": {
      const goal = facts.goals[0];
      if (!goal) return "Belum ada target tabungan. Buat target di menu Savings Goals agar bisa menghitung kebutuhan tabungan realistis.";
      return `Target ${goal.name}: ${formatIDR(goal.saved)} dari ${formatIDR(goal.target)} (${goal.progress}%). ${goal.requiredPerMonth ? `Untuk mencapai target sesuai tanggal, sisihkan sekitar ${formatIDR(goal.requiredPerMonth)} per bulan.` : "Tetapkan tanggal target agar kebutuhan bulanan bisa dihitung."}`;
    }
    case "largest_expense":
      return facts.largest
        ? `Pengeluaran terbesar ${facts.monthLabel} adalah ${formatIDR(facts.largest.amount)}${facts.largest.merchant ? ` di ${facts.largest.merchant}` : ""} pada ${formatDateTimeID(facts.largest.occurredAt)}.`
        : `Belum ada pengeluaran tercatat di ${facts.monthLabel}.`;
    case "balance":
      return `Total saldo dari ${facts.walletCount} dompet aktif adalah ${formatIDR(facts.totalBalance)}.`;
    case "budgets":
      return facts.budgets.length
        ? `Anggaran bulan ini ${formatIDR(facts.budgetTotal)}, terpakai ${formatIDR(facts.budgetSpent)}. ${facts.budgets.filter((b) => b.progress >= 90).length ? `${facts.budgets.filter((b) => b.progress >= 90).length} anggaran sudah kritis atau terlampaui.` : "Semua anggaran masih terkendali."}`
        : "Belum ada anggaran bulan ini. Kamu bisa membuat anggaran per kategori di menu Budgets.";
    case "debts":
      return `Sisa utangmu ${formatIDR(facts.debt.totalPayable)} dan piutang ${formatIDR(facts.debt.totalReceivable)}. Catatan ini tidak memengaruhi arus kas sampai pembayaran dicatat.`;
    case "goals":
      return facts.goals.length
        ? facts.goals.map((goal) => `${goal.name}: ${goal.progress}% (${formatIDR(goal.saved)}/${formatIDR(goal.target)})`).join(" • ")
        : "Belum ada target tabungan yang aktif.";
    case "health":
      return facts.healthScore === null
        ? "Skor kesehatan finansial belum bisa dihitung karena data belum cukup. Catat pemasukan dan pengeluaran minimal satu bulan."
        : `Skor kesehatan finansialmu ${facts.healthScore}/100. Lihat rincian komponen, kekuatan, dan rekomendasi di menu Financial Health.`;
    default:
      return `Ringkasan ${facts.monthLabel}: pemasukan ${formatIDR(facts.income)}, pengeluaran ${formatIDR(facts.expense)}, arus kas bersih ${formatIDR(facts.net)}. Total saldo ${formatIDR(facts.totalBalance)}.${top ? ` Pengeluaran terbesar ada di kategori ${top.name} (${formatIDR(top.total)}).` : ""}`;
  }
}

export function factsToPrompt(facts: FinancialFacts): string {
  return [
    `Periode: ${facts.monthLabel} (hari ke-${facts.daysElapsed} dari ${facts.daysTotal})`,
    `Pemasukan bulan ini: ${formatIDR(facts.income)}`,
    `Pengeluaran bulan ini: ${formatIDR(facts.expense)}`,
    `Arus kas bersih: ${formatIDR(facts.net)}`,
    `Jumlah transaksi bulan ini: ${facts.transactionCount}`,
    `Pengeluaran ${facts.previousLabel}: ${formatIDR(facts.previousExpense)}`,
    `Pengeluaran minggu ini: ${formatIDR(facts.weeklyExpense)} (mulai ${facts.weekStart})`,
    `Rata-rata pengeluaran harian: ${formatIDR(facts.dailyAverage)}`,
    `Total saldo dompet aktif (${facts.walletCount} dompet): ${formatIDR(facts.totalBalance)}`,
    `Kategori pengeluaran teratas: ${facts.categories.map((c) => `${c.name} ${formatIDR(c.total)} (${c.share}%)`).join("; ") || "belum ada"}`,
    `Anggaran: total ${formatIDR(facts.budgetTotal)}, terpakai ${formatIDR(facts.budgetSpent)}${facts.budgets.length ? `; rincian ${facts.budgets.map((b) => `${b.name} ${b.progress}%`).join(", ")}` : ""}`,
    `Pengeluaran terbesar: ${facts.largest ? `${formatIDR(facts.largest.amount)} ${facts.largest.merchant ?? ""} pada ${facts.largest.occurredAt.toISOString()}` : "tidak ada"}`,
    `Tagihan mendatang 30 hari: ${formatIDR(facts.upcomingBillsTotal)} (${facts.upcomingBills.map((b) => `${b.name} ${formatIDR(b.amount)} jatuh tempo ${b.dueDate}`).join("; ") || "tidak ada"})`,
    `Target tabungan: ${facts.goals.map((g) => `${g.name} ${g.progress}% (${formatIDR(g.saved)} dari ${formatIDR(g.target)})`).join("; ") || "belum ada"}`,
    `Utang outstanding: ${formatIDR(facts.debt.totalPayable)}; piutang: ${formatIDR(facts.debt.totalReceivable)}`,
    `Skor kesehatan finansial: ${facts.healthScore ?? "belum tersedia"}/100`,
  ].join("\n");
}

function startOfWeek(date: Date, timezone: string): string {
  const local = new Date(new Date(date).toLocaleString("en-US", { timeZone: timezone }));
  const day = local.getDay();
  const diff = day === 0 ? 6 : day - 1;
  const start = new Date(local);
  start.setDate(start.getDate() - diff);
  return isoDay(start, timezone);
}

// ---------------------------------------------------------------------------
// Conversation persistence
// ---------------------------------------------------------------------------

export type ConversationSummary = { id: string; title: string; updatedAt: Date; messageCount: number };

export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const rows = await db
    .select({
      id: schema.aiConversations.id,
      title: schema.aiConversations.title,
      updatedAt: schema.aiConversations.updatedAt,
      messageCount: sql<number>`(select count(*) from ai_messages m where m.conversation_id = ${schema.aiConversations.id})::int`,
    })
    .from(schema.aiConversations)
    .where(eq(schema.aiConversations.userId, userId))
    .orderBy(desc(schema.aiConversations.updatedAt))
    .limit(30);
  return rows;
}

export async function createConversation(userId: string, title = "Percakapan baru") {
  const [conversation] = await db
    .insert(schema.aiConversations)
    .values({ userId, title })
    .returning();
  return conversation;
}

export async function getConversation(userId: string, id: string) {
  const [conversation] = await db
    .select()
    .from(schema.aiConversations)
    .where(and(eq(schema.aiConversations.id, id), eq(schema.aiConversations.userId, userId)))
    .limit(1);
  if (!conversation) throw notFound("Percakapan tidak ditemukan.");
  return conversation;
}

export async function getConversationMessages(userId: string, conversationId: string) {
  await getConversation(userId, conversationId);
  return db
    .select({
      id: schema.aiMessages.id,
      role: schema.aiMessages.role,
      content: schema.aiMessages.content,
      metadata: schema.aiMessages.metadata,
      createdAt: schema.aiMessages.createdAt,
    })
    .from(schema.aiMessages)
    .where(and(eq(schema.aiMessages.userId, userId), eq(schema.aiMessages.conversationId, conversationId)))
    .orderBy(asc(schema.aiMessages.createdAt));
}

export async function deleteConversation(userId: string, id: string) {
  await getConversation(userId, id);
  await db.delete(schema.aiConversations).where(eq(schema.aiConversations.id, id));
}

export type AssistantReply = {
  conversationId: string;
  answer: string;
  intent: AssistantIntent;
  facts: FinancialFacts;
  aiUsed: boolean;
  aiAvailable: boolean;
};

export async function askFinancialAssistant(
  userId: string,
  question: string,
  conversationId: string | null,
): Promise<AssistantReply> {
  const conversation = conversationId
    ? await getConversation(userId, conversationId)
    : await createConversation(userId, question.slice(0, 60));

  const history = await db
    .select({ role: schema.aiMessages.role, content: schema.aiMessages.content })
    .from(schema.aiMessages)
    .where(and(eq(schema.aiMessages.userId, userId), eq(schema.aiMessages.conversationId, conversation.id)))
    .orderBy(desc(schema.aiMessages.createdAt))
    .limit(8);

  await db.insert(schema.aiMessages).values({
    conversationId: conversation.id,
    userId,
    role: "user",
    content: question,
  });

  const facts = await gatherFinancialFacts(userId);
  const intent = classifyIntent(question);
  const deterministic = buildDeterministicAnswer(intent, facts);

  let answer = deterministic;
  let aiUsed = false;
  const aiAvailable = isAiConfigured();

  if (aiAvailable) {
    try {
      const narrated = await narrateFinancialAnswer({
        question,
        verifiedFacts: factsToPrompt(facts),
        history: history.reverse().map((message) => ({
          role: message.role === "assistant" ? "assistant" : "user",
          content: message.content,
        })),
      });
      if (narrationIsGrounded(narrationContainingAmounts(narrated), facts)) {
        answer = narrated.trim();
        aiUsed = true;
      }
    } catch (error) {
      console.error("[assistant] narration failed, using deterministic answer", error);
    }
  }

  await db.insert(schema.aiMessages).values({
    userId,
    conversationId: conversation.id,
    role: "assistant",
    content: answer,
    metadata: {
      intent,
      aiUsed,
      period: facts.monthLabel,
      facts: {
        income: facts.income,
        expense: facts.expense,
        net: facts.net,
        totalBalance: facts.totalBalance,
      },
    },
  });

  if (conversation.title === "Percakapan baru") {
    await db
      .update(schema.aiConversations)
      .set({ title: question.slice(0, 60), updatedAt: new Date() })
      .where(eq(schema.aiConversations.id, conversation.id));
  } else {
    await db
      .update(schema.aiConversations)
      .set({ updatedAt: new Date() })
      .where(eq(schema.aiConversations.id, conversation.id));
  }

  return { conversationId: conversation.id, answer, intent, facts, aiUsed, aiAvailable };
}


/** Extracts Rp amounts mentioned in a narration so they can be verified. */
export function narrationContainingAmounts(text: string): number[] {
  const matches = text.match(/Rp\s?[\d.,]+/g) ?? [];
  return matches
    .map((match) => Number(match.replace(/Rp\s?/, "").replace(/\./g, "").replace(",", ".")))
    .filter((value) => Number.isFinite(value));
}

/** Guards against hallucinations: every narrated amount must exist in the facts. */
export function narrationIsGrounded(amounts: number[], facts: FinancialFacts): boolean {
  const allowed = new Set<number>([
    Math.round(facts.income),
    Math.round(facts.expense),
    Math.round(facts.net),
    Math.round(facts.totalBalance),
    Math.round(facts.previousExpense),
    Math.round(facts.weeklyExpense),
    Math.round(facts.dailyAverage),
    Math.round(facts.budgetTotal),
    Math.round(facts.budgetSpent),
    Math.round(facts.upcomingBillsTotal),
    ...facts.categories.map((category) => Math.round(category.total)),
    ...facts.budgets.map((budget) => Math.round(budget.amount)),
    ...facts.budgets.map((budget) => Math.round(budget.spent)),
    ...facts.goals.map((goal) => Math.round(goal.target)),
    ...facts.goals.map((goal) => Math.round(goal.saved)),
    ...(facts.largest ? [Math.round(facts.largest.amount)] : []),
  ]);

  return amounts.every((amount) => allowed.has(Math.round(amount)));
}
