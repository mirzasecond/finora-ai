import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { money } from "@/lib/money";
import { getBudgetsWithSpent, type BudgetProgress } from "@/lib/services/analytics";
import type { MonthRange } from "@/lib/time";
import type { z } from "zod";
import type { budgetSchema } from "@/lib/validation";

export async function listBudgets(userId: string, range: MonthRange): Promise<BudgetProgress[]> {
  return getBudgetsWithSpent(userId, range);
}

export async function createBudget(
  userId: string,
  input: z.infer<typeof budgetSchema>,
): Promise<BudgetProgress & { categoryName: string }> {
  const [category] = await db
    .select()
    .from(schema.categories)
    .where(and(eq(schema.categories.id, input.categoryId), eq(schema.categories.userId, userId)))
    .limit(1);
  if (!category) throw badRequest("Kategori tidak ditemukan.");
  if (category.type !== "expense") throw badRequest("Anggaran hanya untuk kategori pengeluaran.");

  const periodMonth = `${input.periodMonth}-01`;
  const [existing] = await db
    .select({ id: schema.budgets.id })
    .from(schema.budgets)
    .where(
      and(
        eq(schema.budgets.userId, userId),
        eq(schema.budgets.categoryId, input.categoryId),
        eq(schema.budgets.periodMonth, periodMonth),
      ),
    )
    .limit(1);
  if (existing) {
    throw conflict("Anggaran untuk kategori ini sudah ada pada periode tersebut. Ubah anggaran yang sudah ada.");
  }

  const [created] = await db
    .insert(schema.budgets)
    .values({
      userId,
      categoryId: input.categoryId,
      amount: money(input.amount).toFixed(2),
      periodMonth,
    })
    .returning();

  return {
    id: created.id,
    categoryId: created.categoryId,
    categoryName: category.name,
    color: category.color,
    icon: category.icon,
    amount: Number(created.amount),
    spent: 0,
    remaining: Number(created.amount),
    progress: 0,
    status: "safe",
  };
}

export async function updateBudget(userId: string, id: string, amount: string | number) {
  const [budget] = await db
    .select()
    .from(schema.budgets)
    .where(and(eq(schema.budgets.id, id), eq(schema.budgets.userId, userId)))
    .limit(1);
  if (!budget) throw notFound("Anggaran tidak ditemukan.");

  const [updated] = await db
    .update(schema.budgets)
    .set({ amount: money(amount).toFixed(2), updatedAt: new Date() })
    .where(eq(schema.budgets.id, id))
    .returning();
  return updated;
}

export async function deleteBudget(userId: string, id: string) {
  const [budget] = await db
    .select()
    .from(schema.budgets)
    .where(and(eq(schema.budgets.id, id), eq(schema.budgets.userId, userId)))
    .limit(1);
  if (!budget) throw notFound("Anggaran tidak ditemukan.");
  await db.delete(schema.budgets).where(eq(schema.budgets.id, id));
}

