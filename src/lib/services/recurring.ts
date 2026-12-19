import "server-only";

import { and, asc, eq, lte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { badRequest, notFound } from "@/lib/errors";
import { money } from "@/lib/money";
import { addFrequency, fromLocalInput, isoDay } from "@/lib/time";
import { createTransaction } from "@/lib/services/transactions";
import { getWallet } from "@/lib/services/wallets";
import type { z } from "zod";
import type { recurringSchema } from "@/lib/validation";

export type RecurringView = {
  id: string;
  name: string;
  type: "income" | "expense";
  amount: number;
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  intervalCount: number;
  nextDueDate: string;
  lastGeneratedDate: string | null;
  isActive: boolean;
  autoGenerate: boolean;
  reminderDays: number;
  merchant: string | null;
  description: string | null;
  walletName: string;
  walletId: string;
  categoryName: string | null;
  daysUntilDue: number;
};

export async function listRecurring(userId: string): Promise<RecurringView[]> {
  const result = await db.execute(sql`
    select r.id, r.name, r.type, r.amount::text as amount, r.frequency, r.interval_count,
           r.next_due_date::text as next_due_date, r.last_generated_date::text as last_generated_date,
           r.is_active, r.auto_generate, r.reminder_days, r.merchant, r.description,
           w.name as wallet_name, w.id as wallet_id, c.name as category_name
    from recurring_transactions r
    join wallets w on w.id = r.wallet_id
    left join categories c on c.id = r.category_id
    where r.user_id = ${userId}::uuid
    order by r.next_due_date asc
  `);

  const today = isoDay(new Date());
  return (result.rows as unknown as Array<Record<string, unknown>>).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    type: row.type as RecurringView["type"],
    amount: Number(row.amount),
    frequency: row.frequency as RecurringView["frequency"],
    intervalCount: Number(row.interval_count),
    nextDueDate: row.next_due_date as string,
    lastGeneratedDate: (row.last_generated_date as string) ?? null,
    isActive: Boolean(row.is_active),
    autoGenerate: Boolean(row.auto_generate),
    reminderDays: Number(row.reminder_days),
    merchant: (row.merchant as string) ?? null,
    description: (row.description as string) ?? null,
    walletName: row.wallet_name as string,
    walletId: row.wallet_id as string,
    categoryName: (row.category_name as string) ?? null,
    daysUntilDue: Math.round((new Date(`${row.next_due_date}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86_400_000),
  }));
}

export async function createRecurring(userId: string, input: z.infer<typeof recurringSchema>) {
  await getWallet(userId, input.walletId);
  if (input.categoryId) {
    const [category] = await db
      .select()
      .from(schema.categories)
      .where(and(eq(schema.categories.id, input.categoryId), eq(schema.categories.userId, userId)))
      .limit(1);
    if (!category) throw badRequest("Kategori tidak ditemukan.");
    if (category.type !== input.type) throw badRequest("Kategori harus sesuai dengan jenis transaksi.");
  }

  const [created] = await db
    .insert(schema.recurringTransactions)
    .values({
      userId,
      name: input.name,
      type: input.type,
      amount: money(input.amount).toFixed(2),
      walletId: input.walletId,
      categoryId: input.categoryId ?? null,
      merchant: input.merchant ?? null,
      description: input.description ?? null,
      frequency: input.frequency,
      intervalCount: input.intervalCount,
      nextDueDate: input.nextDueDate,
      autoGenerate: input.autoGenerate,
      isActive: input.isActive,
      reminderDays: input.reminderDays,
    })
    .returning();
  return created;
}

export async function updateRecurring(
  userId: string,
  id: string,
  input: Partial<z.infer<typeof recurringSchema>> & { isActive?: boolean },
) {
  const [rule] = await db
    .select()
    .from(schema.recurringTransactions)
    .where(and(eq(schema.recurringTransactions.id, id), eq(schema.recurringTransactions.userId, userId)))
    .limit(1);
  if (!rule) throw notFound("Tagihan berulang tidak ditemukan.");

  const [updated] = await db
    .update(schema.recurringTransactions)
    .set({
      ...(input.name ? { name: input.name } : {}),
      ...(input.type ? { type: input.type } : {}),
      ...(input.amount !== undefined ? { amount: money(input.amount).toFixed(2) } : {}),
      ...(input.walletId ? { walletId: input.walletId } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId ?? null } : {}),
      ...(input.merchant !== undefined ? { merchant: input.merchant ?? null } : {}),
      ...(input.description !== undefined ? { description: input.description ?? null } : {}),
      ...(input.frequency ? { frequency: input.frequency } : {}),
      ...(input.intervalCount ? { intervalCount: input.intervalCount } : {}),
      ...(input.nextDueDate ? { nextDueDate: input.nextDueDate } : {}),
      ...(input.autoGenerate !== undefined ? { autoGenerate: input.autoGenerate } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      ...(input.reminderDays !== undefined ? { reminderDays: input.reminderDays } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.recurringTransactions.id, id))
    .returning();
  return updated;
}

export async function deleteRecurring(userId: string, id: string) {
  const [rule] = await db
    .select()
    .from(schema.recurringTransactions)
    .where(and(eq(schema.recurringTransactions.id, id), eq(schema.recurringTransactions.userId, userId)))
    .limit(1);
  if (!rule) throw notFound("Tagihan berulang tidak ditemukan.");
  await db.delete(schema.recurringTransactions).where(eq(schema.recurringTransactions.id, id));
}

/**
 * Materialises due occurrences for one rule. The unique index on
 * (recurring_id, recurring_period) guarantees at-most-once generation.
 */
export async function generateRecurring(userId: string, id: string, timezone: string, untilDate = isoDay(new Date())) {
  const [rule] = await db
    .select()
    .from(schema.recurringTransactions)
    .where(and(eq(schema.recurringTransactions.id, id), eq(schema.recurringTransactions.userId, userId)))
    .limit(1);
  if (!rule) throw notFound("Tagihan berulang tidak ditemukan.");
  if (!rule.isActive) throw badRequest("Tagihan berulang sedang tidak aktif.");

  const created: string[] = [];
  let period = rule.nextDueDate;
  let guard = 0;

  while (period <= untilDate && guard < 24) {
    guard += 1;
    try {
      const transaction = await createTransaction(
        userId,
        {
          type: rule.type,
          amount: money(rule.amount),
          walletId: rule.walletId,
          transferWalletId: null,
          categoryId: rule.categoryId,
          merchant: rule.merchant,
          description: rule.description ?? `Tagihan berulang: ${rule.name}`,
          occurredAt: "",
          occurredAtInstant: fromLocalInput(`${period}T08:00:00`, timezone),
          paymentMethod: null,
          reference: null,
          receiptId: null,
        },
        { timezone, source: "recurring", recurring: { id: rule.id, period } },
      );
      created.push(transaction.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (!/unique|duplicate/i.test(message)) throw error;
    }
    period = addFrequency(period, rule.frequency, rule.intervalCount);
  }

  const [updated] = await db
    .update(schema.recurringTransactions)
    .set({
      nextDueDate: period,
      lastGeneratedDate: created.length ? untilDate : rule.lastGeneratedDate,
      updatedAt: new Date(),
    })
    .where(eq(schema.recurringTransactions.id, rule.id))
    .returning();

  return { created, rule: updated };
}

/** Auto-generates every due rule flagged `autoGenerate`. */
export async function runAutoGeneration(userId: string, timezone: string) {
  const today = isoDay(new Date());
  const rules = await db
    .select()
    .from(schema.recurringTransactions)
    .where(
      and(
        eq(schema.recurringTransactions.userId, userId),
        eq(schema.recurringTransactions.isActive, true),
        eq(schema.recurringTransactions.autoGenerate, true),
        lte(schema.recurringTransactions.nextDueDate, today),
      ),
    )
    .orderBy(asc(schema.recurringTransactions.nextDueDate));

  let generated = 0;
  for (const rule of rules) {
    const result = await generateRecurring(userId, rule.id, timezone);
    generated += result.created.length;
  }
  return generated;
}

export async function upcomingBills(userId: string, withinDays = 30) {
  const rules = await listRecurring(userId);
  return rules
    .filter((rule) => rule.isActive && rule.type === "expense" && rule.daysUntilDue <= withinDays)
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
}

export async function sumUpcomingBills(userId: string, withinDays = 30, timezone = "Asia/Jakarta") {
  void timezone;
  const bills = await upcomingBills(userId, withinDays);
  return bills.reduce((acc, bill) => acc + bill.amount, 0);
}
