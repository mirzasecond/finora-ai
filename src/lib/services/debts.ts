import "server-only";

import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { badRequest, notFound } from "@/lib/errors";
import { money } from "@/lib/money";
import { isoDay } from "@/lib/time";
import { createTransaction } from "@/lib/services/transactions";
import { findCategoryByName } from "@/lib/services/categories";
import type { z } from "zod";
import type { debtPaymentSchema, debtSchema } from "@/lib/validation";

export type DebtView = {
  id: string;
  direction: "payable" | "receivable";
  counterparty: string;
  amount: number;
  paid: number;
  remaining: number;
  dueDate: string | null;
  description: string | null;
  status: "open" | "partial" | "settled" | "overdue";
  payments: number;
  daysUntilDue: number | null;
};

export async function listDebts(userId: string): Promise<DebtView[]> {
  const result = await db.execute(sql`
    select d.id, d.direction, d.counterparty, d.amount::text as amount, d.due_date::text as due_date,
      d.description,
      coalesce((select sum(p.amount) from debt_payments p where p.debt_id = d.id), 0)::text as paid,
      (select count(*) from debt_payments p where p.debt_id = d.id) as payments
    from debts d
    where d.user_id = ${userId}::uuid
    order by d.created_at desc
  `);

  const today = isoDay(new Date());
  return (result.rows as unknown as Array<Record<string, unknown>>).map((row) => {
    const amount = Number(row.amount);
    const paid = Number(row.paid ?? 0);
    const remaining = Math.max(amount - paid, 0);
    const dueDate = (row.due_date as string) ?? null;
    const overdue = Boolean(dueDate && dueDate < today && remaining > 0);
    const status: DebtView["status"] =
      remaining <= 0 ? "settled" : overdue ? "overdue" : paid > 0 ? "partial" : "open";

    return {
      id: row.id as string,
      direction: row.direction as DebtView["direction"],
      counterparty: row.counterparty as string,
      amount,
      paid,
      remaining,
      dueDate,
      description: (row.description as string) ?? null,
      status,
      payments: Number(row.payments ?? 0),
      daysUntilDue: dueDate
        ? Math.round(
            (new Date(`${dueDate}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86_400_000,
          )
        : null,
    };
  });
}

export async function createDebt(userId: string, input: z.infer<typeof debtSchema>) {
  const [created] = await db
    .insert(schema.debts)
    .values({
      userId,
      direction: input.direction,
      counterparty: input.counterparty,
      amount: money(input.amount).toFixed(2),
      dueDate: input.dueDate ?? null,
      description: input.description ?? null,
    })
    .returning();
  return created;
}

export async function updateDebt(userId: string, id: string, input: Partial<z.infer<typeof debtSchema>>) {
  const [debt] = await db
    .select()
    .from(schema.debts)
    .where(and(eq(schema.debts.id, id), eq(schema.debts.userId, userId)))
    .limit(1);
  if (!debt) throw notFound("Catatan utang/piutang tidak ditemukan.");

  const [updated] = await db
    .update(schema.debts)
    .set({
      ...(input.counterparty ? { counterparty: input.counterparty } : {}),
      ...(input.amount !== undefined ? { amount: money(input.amount).toFixed(2) } : {}),
      ...(input.dueDate !== undefined ? { dueDate: input.dueDate ?? null } : {}),
      ...(input.description !== undefined ? { description: input.description ?? null } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.debts.id, id))
    .returning();
  return updated;
}

export async function deleteDebt(userId: string, id: string) {
  const [debt] = await db
    .select({ id: schema.debts.id })
    .from(schema.debts)
    .where(and(eq(schema.debts.id, id), eq(schema.debts.userId, userId)))
    .limit(1);
  if (!debt) throw notFound("Catatan utang/piutang tidak ditemukan.");
  await db.delete(schema.debts).where(eq(schema.debts.id, id));
}

export async function addDebtPayment(
  userId: string,
  input: z.infer<typeof debtPaymentSchema>,
  timezone: string,
) {
  const [debt] = await db
    .select()
    .from(schema.debts)
    .where(and(eq(schema.debts.id, input.debtId), eq(schema.debts.userId, userId)))
    .limit(1);
  if (!debt) throw notFound("Catatan utang/piutang tidak ditemukan.");

  const [{ paid }] = await db
    .select({ paid: sql<string>`coalesce(sum(amount), 0)::text` })
    .from(schema.debtPayments)
    .where(eq(schema.debtPayments.debtId, debt.id));

  const remaining = money(debt.amount).minus(money(paid));
  if (money(input.amount).greaterThan(remaining)) {
    throw badRequest("Nominal pembayaran melebihi sisa kewajiban.");
  }
  if (input.createTransaction && !input.walletId) {
    throw badRequest("Pilih dompet agar pembayaran tercatat sebagai transaksi.");
  }

  return db.transaction(async (tx) => {
    let transactionId: string | null = null;

    if (input.createTransaction && input.walletId) {
      const isPayable = debt.direction === "payable";
      const category = await findCategoryByName(userId, isPayable ? "Lainnya" : "Pendapatan Lain", isPayable ? "expense" : "income");
      const transaction = await createTransaction(
        userId,
        {
          type: isPayable ? "expense" : "income",
          amount: input.amount,
          walletId: input.walletId,
          transferWalletId: null,
          categoryId: category?.id ?? null,
          merchant: debt.counterparty,
          description: isPayable ? `Pembayaran utang ke ${debt.counterparty}` : `Penerimaan piutang dari ${debt.counterparty}`,
          occurredAt: "",
          occurredAtInstant: input.paidAt ? new Date(input.paidAt) : new Date(),
          paymentMethod: null,
          reference: null,
          receiptId: null,
        },
        { timezone, source: "system", executor: tx },
      );
      transactionId = transaction.id;
    }

    const [payment] = await tx
      .insert(schema.debtPayments)
      .values({
        userId,
        debtId: debt.id,
        amount: money(input.amount).toFixed(2),
        paidAt: input.paidAt ? new Date(input.paidAt) : new Date(),
        walletId: input.walletId ?? null,
        transactionId,
        note: input.note ?? null,
      })
      .returning();

    const newPaid = money(paid).plus(money(input.amount));
    const status = newPaid.greaterThanOrEqualTo(debt.amount) ? "settled" : "partial";
    await tx.update(schema.debts).set({ status, updatedAt: new Date() }).where(eq(schema.debts.id, debt.id));

    return payment;
  });
}

export async function listDebtPayments(userId: string, debtId: string) {
  return db
    .select()
    .from(schema.debtPayments)
    .where(and(eq(schema.debtPayments.userId, userId), eq(schema.debtPayments.debtId, debtId)))
    .orderBy(desc(schema.debtPayments.paidAt));
}

export async function debtSummary(userId: string) {
  const debts = await listDebts(userId);
  const payable = debts.filter((debt) => debt.direction === "payable" && debt.remaining > 0);
  const receivable = debts.filter((debt) => debt.direction === "receivable" && debt.remaining > 0);
  return {
    totalPayable: payable.reduce((acc, debt) => acc + debt.remaining, 0),
    payableCount: payable.length,
    totalReceivable: receivable.reduce((acc, debt) => acc + debt.remaining, 0),
    receivableCount: receivable.length,
  };
}

export async function upcomingDebts(userId: string, withinDays = 14) {
  const debts = await listDebts(userId);
  return debts
    .filter((debt) => debt.remaining > 0 && debt.daysUntilDue !== null && debt.daysUntilDue <= withinDays)
    .sort((a, b) => (a.dueDate ?? "").localeCompare(b.dueDate ?? ""));
}

export { asc };
