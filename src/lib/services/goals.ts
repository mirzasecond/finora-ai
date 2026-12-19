import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { badRequest, notFound } from "@/lib/errors";
import { money } from "@/lib/money";
import { daysBetween, fromLocalInput, isoDay } from "@/lib/time";
import { createTransaction } from "@/lib/services/transactions";
import { ensureSavingsWallet, getWallet } from "@/lib/services/wallets";
import type { z } from "zod";
import type { contributionSchema, savingsGoalSchema } from "@/lib/validation";

export type GoalView = {
  id: string;
  name: string;
  targetAmount: number;
  saved: number;
  remaining: number;
  progress: number;
  targetDate: string | null;
  description: string | null;
  color: string;
  status: "active" | "achieved" | "archived";
  contributionCount: number;
  requiredPerDay: number | null;
  requiredPerWeek: number | null;
  requiredPerMonth: number | null;
  estimatedCompletion: string | null;
  isOverdue: boolean;
};

type GoalRow = {
  id: string;
  name: string;
  target_amount: string;
  target_date: string | null;
  description: string | null;
  color: string;
  status: GoalView["status"];
  saved: string;
  contribution_count: number;
  last_contribution: Date | null;
};

export async function listGoals(userId: string): Promise<GoalView[]> {
  const result = await db.execute(sql`
    select g.id, g.name, g.target_amount, g.target_date::text as target_date, g.description, g.color, g.status,
      coalesce((select sum(c.amount) from savings_contributions c where c.goal_id = g.id), 0)::text as saved,
      (select count(*) from savings_contributions c where c.goal_id = g.id) as contribution_count,
      (select max(c.contributed_at) from savings_contributions c where c.goal_id = g.id) as last_contribution
    from savings_goals g
    where g.user_id = ${userId}::uuid and g.status <> 'archived'
    order by g.created_at asc
  `);

  return (result.rows as unknown as GoalRow[]).map((row) => {
    const target = Number(row.target_amount);
    const saved = Number(row.saved ?? 0);
    const remaining = Math.max(target - saved, 0);
    const progress = target > 0 ? Math.min(Math.round((saved / target) * 1000) / 10, 100) : 0;
    const today = isoDay(new Date());
    let perDay: number | null = null;
    let perWeek: number | null = null;
    let perMonth: number | null = null;
    let estimatedCompletion: string | null = null;

    if (row.target_date) {
      const daysLeft = Math.max(daysBetween(today, row.target_date), 1);
      perDay = remaining / daysLeft;
      perWeek = (remaining / daysLeft) * 7;
      perMonth = (remaining / daysLeft) * 30;
    }

    if (remaining <= 0) {
      estimatedCompletion = isoDay(new Date());
    } else if (row.contribution_count > 1 && row.last_contribution) {
      const monthsElapsed = Math.max(
        Math.ceil(daysBetween(new Date(row.last_contribution as unknown as string), new Date()) / 30),
        1,
      );
      const avgPerMonth = saved / monthsElapsed;
      if (avgPerMonth > 0) {
        const monthsNeeded = remaining / avgPerMonth;
        const estimate = new Date();
        estimate.setDate(estimate.getDate() + Math.ceil(monthsNeeded * 30));
        estimatedCompletion = isoDay(estimate);
      }
    }

    return {
      id: row.id,
      name: row.name,
      targetAmount: target,
      saved,
      remaining,
      progress,
      targetDate: row.target_date,
      description: row.description,
      color: row.color,
      status: saved >= target ? "achieved" : row.status,
      contributionCount: Number(row.contribution_count ?? 0),
      requiredPerDay: perDay,
      requiredPerWeek: perWeek,
      requiredPerMonth: perMonth,
      estimatedCompletion,
      isOverdue: Boolean(row.target_date && row.target_date < today && remaining > 0),
    };
  });
}

export async function createGoal(userId: string, input: z.infer<typeof savingsGoalSchema>) {
  const [created] = await db
    .insert(schema.savingsGoals)
    .values({
      userId,
      name: input.name,
      targetAmount: money(input.targetAmount).toFixed(2),
      targetDate: input.targetDate ?? null,
      description: input.description ?? null,
      color: input.color,
    })
    .returning();
  return created;
}

export async function updateGoal(userId: string, id: string, input: Partial<z.infer<typeof savingsGoalSchema>>) {
  const [goal] = await db
    .select()
    .from(schema.savingsGoals)
    .where(and(eq(schema.savingsGoals.id, id), eq(schema.savingsGoals.userId, userId)))
    .limit(1);
  if (!goal) throw notFound("Target tabungan tidak ditemukan.");

  const [updated] = await db
    .update(schema.savingsGoals)
    .set({
      ...(input.name ? { name: input.name } : {}),
      ...(input.targetAmount !== undefined ? { targetAmount: money(input.targetAmount).toFixed(2) } : {}),
      ...(input.targetDate !== undefined ? { targetDate: input.targetDate ?? null } : {}),
      ...(input.description !== undefined ? { description: input.description ?? null } : {}),
      ...(input.color ? { color: input.color } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.savingsGoals.id, id))
    .returning();
  return updated;
}

export async function deleteGoal(userId: string, id: string) {
  const [goal] = await db
    .select()
    .from(schema.savingsGoals)
    .where(and(eq(schema.savingsGoals.id, id), eq(schema.savingsGoals.userId, userId)))
    .limit(1);
  if (!goal) throw notFound("Target tabungan tidak ditemukan.");

  // Contributions stay in the ledger (they are real transfers); only the goal
  // record and its contribution metadata are removed.
  await db.delete(schema.savingsGoals).where(eq(schema.savingsGoals.id, id));
}

export async function addContribution(
  userId: string,
  input: z.infer<typeof contributionSchema>,
  timezone: string,
) {
  const [goal] = await db
    .select()
    .from(schema.savingsGoals)
    .where(and(eq(schema.savingsGoals.id, input.goalId), eq(schema.savingsGoals.userId, userId)))
    .limit(1);
  if (!goal) throw notFound("Target tabungan tidak ditemukan.");
  if (goal.status === "archived") throw badRequest("Target tabungan sudah diarsipkan.");

  await getWallet(userId, input.walletId);

  return db.transaction(async (tx) => {
    const savingsWallet = await ensureSavingsWallet(userId, tx);
    if (savingsWallet.id === input.walletId) {
      throw badRequest("Pilih dompet sumber selain dompet Tabungan.");
    }

    const occurredAt = input.contributedAt ? fromLocalInput(input.contributedAt, timezone) : new Date();

    const transaction = await createTransaction(
      userId,
      {
        type: "transfer",
        amount: input.amount,
        walletId: input.walletId,
        transferWalletId: savingsWallet.id,
        categoryId: null,
        merchant: null,
        description: input.note || `Kontribusi tabungan: ${goal.name}`,
        occurredAt: "",
        occurredAtInstant: occurredAt,
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone, source: "system", savingsGoalId: goal.id, executor: tx },
    );

    const [contribution] = await tx
      .insert(schema.savingsContributions)
      .values({
        userId,
        goalId: goal.id,
        amount: money(input.amount).toFixed(2),
        walletId: input.walletId,
        transactionId: transaction.id,
        note: input.note ?? null,
        contributedAt: occurredAt,
      })
      .returning();

    const [{ total }] = await tx
      .select({ total: sql<string>`coalesce(sum(amount), 0)::text` })
      .from(schema.savingsContributions)
      .where(eq(schema.savingsContributions.goalId, goal.id));

    const achieved = money(total).greaterThanOrEqualTo(goal.targetAmount);
    if (achieved && goal.status !== "achieved") {
      await tx.update(schema.savingsGoals).set({ status: "achieved" }).where(eq(schema.savingsGoals.id, goal.id));
    }

    return { contribution, transaction, achieved };
  });
}

export async function listContributions(userId: string, goalId: string) {
  const result = await db
    .select({
      id: schema.savingsContributions.id,
      amount: schema.savingsContributions.amount,
      contributedAt: schema.savingsContributions.contributedAt,
      note: schema.savingsContributions.note,
      walletId: schema.savingsContributions.walletId,
    })
    .from(schema.savingsContributions)
    .where(and(eq(schema.savingsContributions.userId, userId), eq(schema.savingsContributions.goalId, goalId)))
    .orderBy(desc(schema.savingsContributions.contributedAt));
  return result;
}

export async function getGoal(userId: string, goalId: string) {
  const goals = await listGoals(userId);
  const goal = goals.find((item) => item.id === goalId);
  if (!goal) throw notFound("Target tabungan tidak ditemukan.");
  return goal;
}
