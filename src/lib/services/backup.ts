import "server-only";

import { eq } from "drizzle-orm";

import { db, schema } from "@/lib/db";
import { badRequest } from "@/lib/errors";
import { money } from "@/lib/money";

type BackupPayload = {
  app?: string;
  version?: number;
  wallets?: Array<Record<string, unknown>>;
  categories?: Array<Record<string, unknown>>;
  transactions?: Array<Record<string, unknown>>;
  budgets?: Array<Record<string, unknown>>;
  goals?: Array<Record<string, unknown>>;
  contributions?: Array<Record<string, unknown>>;
  recurring?: Array<Record<string, unknown>>;
  debts?: Array<Record<string, unknown>>;
  payments?: Array<Record<string, unknown>>;
};

const str = (value: unknown): string | null => (typeof value === "string" && value.length ? value : null);
const num = (value: unknown): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * Restores a FINORA backup into the current account. Existing financial records
 * are replaced (never merged) inside a single transaction, so a failed restore
 * leaves the previous data untouched.
 */
export async function restoreBackup(userId: string, payload: unknown) {
  const data = payload as BackupPayload;
  if (!data || data.app !== "FINORA AI") throw badRequest("Berkas backup tidak dikenali.");
  if (data.version !== 1) throw badRequest("Versi backup tidak didukung.");
  if (!Array.isArray(data.wallets) || !Array.isArray(data.categories)) {
    throw badRequest("Struktur berkas backup tidak lengkap.");
  }

  return db.transaction(async (tx) => {
    await tx.delete(schema.transactions).where(eq(schema.transactions.userId, userId));
    await tx.delete(schema.budgets).where(eq(schema.budgets.userId, userId));
    await tx.delete(schema.savingsGoals).where(eq(schema.savingsGoals.userId, userId));
    await tx.delete(schema.recurringTransactions).where(eq(schema.recurringTransactions.userId, userId));
    await tx.delete(schema.debts).where(eq(schema.debts.userId, userId));
    await tx.delete(schema.notifications).where(eq(schema.notifications.userId, userId));
    await tx.delete(schema.categories).where(eq(schema.categories.userId, userId));
    await tx.delete(schema.wallets).where(eq(schema.wallets.userId, userId));

    const categoryMap = new Map<string, string>();
    for (const category of data.categories ?? []) {
      const name = str(category.name);
      const type = category.type === "income" ? "income" : category.type === "expense" ? "expense" : null;
      if (!name || !type) continue;
      const [created] = await tx
        .insert(schema.categories)
        .values({
          userId,
          name,
          type,
          icon: str(category.icon) ?? "tag",
          color: str(category.color) ?? "#64748b",
          isSystem: Boolean(category.isSystem),
        })
        .onConflictDoNothing()
        .returning();
      if (created) categoryMap.set(String(category.id), created.id);
    }

    const walletMap = new Map<string, string>();
    for (const wallet of data.wallets ?? []) {
      const name = str(wallet.name);
      if (!name) continue;
      const type = ["cash", "bank", "ewallet", "credit", "savings", "investment", "other"].includes(String(wallet.type))
        ? (wallet.type as "cash")
        : "cash";
      const [created] = await tx
        .insert(schema.wallets)
        .values({
          userId,
          name,
          type,
          provider: str(wallet.provider),
          openingBalance: money(num(wallet.openingBalance)).toFixed(2),
          color: str(wallet.color) ?? "#10b981",
          icon: str(wallet.icon) ?? "wallet",
          notes: str(wallet.notes),
        })
        .onConflictDoNothing()
        .returning();
      if (created) walletMap.set(String(wallet.id), created.id);
    }

    const transactionMap = new Map<string, string>();
    let restoredTransactions = 0;
    for (const transaction of data.transactions ?? []) {
      const walletId = walletMap.get(String(transaction.walletId));
      if (!walletId) continue;
      const type = transaction.type;
      if (type !== "income" && type !== "expense" && type !== "transfer") continue;
      const amount = num(transaction.amount);
      if (amount <= 0) continue;
      const transferWalletId = type === "transfer" ? walletMap.get(String(transaction.transferWalletId)) : null;
      if (type === "transfer" && (!transferWalletId || transferWalletId === walletId)) continue;

      const [created] = await tx
        .insert(schema.transactions)
        .values({
          userId,
          type,
          amount: money(amount).toFixed(2),
          walletId,
          transferWalletId: transferWalletId ?? null,
          categoryId: type === "transfer" ? null : (categoryMap.get(String(transaction.categoryId)) ?? null),
          merchant: str(transaction.merchant),
          description: str(transaction.description),
          occurredAt: transaction.occurredAt ? new Date(String(transaction.occurredAt)) : new Date(),
          paymentMethod: str(transaction.paymentMethod),
          reference: str(transaction.reference),
          source: "manual",
        })
        .returning();
      if (created) {
        transactionMap.set(String(transaction.id), created.id);
        restoredTransactions += 1;
      }
    }

    let restoredBudgets = 0;
    for (const budget of data.budgets ?? []) {
      const categoryId = categoryMap.get(String(budget.categoryId));
      const periodMonth = str(budget.periodMonth);
      if (!categoryId || !periodMonth) continue;
      await tx
        .insert(schema.budgets)
        .values({ userId, categoryId, amount: money(num(budget.amount)).toFixed(2), periodMonth })
        .onConflictDoNothing();
      restoredBudgets += 1;
    }

    const goalMap = new Map<string, string>();
    for (const goal of data.goals ?? []) {
      const name = str(goal.name);
      if (!name) continue;
      const [created] = await tx
        .insert(schema.savingsGoals)
        .values({
          userId,
          name,
          targetAmount: money(num(goal.targetAmount)).toFixed(2),
          targetDate: str(goal.targetDate),
          description: str(goal.description),
          color: str(goal.color) ?? "#10b981",
          status: goal.status === "achieved" ? "achieved" : "active",
        })
        .returning();
      if (created) goalMap.set(String(goal.id), created.id);
    }

    for (const contribution of data.contributions ?? []) {
      const goalId = goalMap.get(String(contribution.goalId));
      const walletId = walletMap.get(String(contribution.walletId));
      if (!goalId || !walletId) continue;
      await tx.insert(schema.savingsContributions).values({
        userId,
        goalId,
        walletId,
        amount: money(num(contribution.amount)).toFixed(2),
        transactionId: transactionMap.get(String(contribution.transactionId)) ?? null,
        note: str(contribution.note),
        contributedAt: contribution.contributedAt ? new Date(String(contribution.contributedAt)) : new Date(),
      });
    }

    for (const rule of data.recurring ?? []) {
      const walletId = walletMap.get(String(rule.walletId));
      const nextDueDate = str(rule.nextDueDate);
      if (!walletId || !nextDueDate) continue;
      await tx.insert(schema.recurringTransactions).values({
        userId,
        name: str(rule.name) ?? "Tagihan",
        type: rule.type === "income" ? "income" : "expense",
        amount: money(num(rule.amount)).toFixed(2),
        walletId,
        categoryId: categoryMap.get(String(rule.categoryId)) ?? null,
        frequency: ["daily", "weekly", "monthly", "yearly"].includes(String(rule.frequency))
          ? (rule.frequency as "monthly")
          : "monthly",
        intervalCount: Math.max(1, Math.round(num(rule.intervalCount) || 1)),
        nextDueDate,
        isActive: rule.isActive !== false,
        autoGenerate: Boolean(rule.autoGenerate),
      });
    }

    for (const debt of data.debts ?? []) {
      const counterparty = str(debt.counterparty);
      if (!counterparty) continue;
      await tx.insert(schema.debts).values({
        userId,
        direction: debt.direction === "receivable" ? "receivable" : "payable",
        counterparty,
        amount: money(num(debt.amount)).toFixed(2),
        dueDate: str(debt.dueDate),
        description: str(debt.description),
        status: debt.status === "settled" ? "settled" : debt.status === "partial" ? "partial" : "open",
      });
    }

    return { restoredTransactions, restoredBudgets, wallets: walletMap.size, categories: categoryMap.size };
  });
}
