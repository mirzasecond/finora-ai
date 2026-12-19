import "server-only";

import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { db, schema } from "@/lib/db";
import { zonedDateRange, zonedToInstant } from "@/lib/time";
import { badRequest, notFound } from "@/lib/errors";
import { money } from "@/lib/money";
import type { TransactionInput } from "@/lib/validation";

export type TransactionFilters = {
  search?: string;
  type?: "income" | "expense" | "transfer";
  walletId?: string;
  categoryId?: string;
  from?: string;
  to?: string;
  minAmount?: number;
  maxAmount?: number;
  sort?: "date_desc" | "date_asc" | "amount_desc" | "amount_asc";
  page?: number;
  pageSize?: number;
};

export type TransactionRow = {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: string;
  occurredAt: Date;
  merchant: string | null;
  description: string | null;
  paymentMethod: string | null;
  reference: string | null;
  source: "manual" | "scan" | "recurring" | "system";
  receiptId: string | null;
  savingsGoalId: string | null;
  savingsTransfer: boolean;
  wallet: { id: string; name: string; color: string } | null;
  transferWallet: { id: string; name: string; color: string } | null;
  category: { id: string; name: string; color: string; icon: string } | null;
};

const tx = schema.transactions;
const sourceWallet = alias(schema.wallets, "w");
const destWallet = alias(schema.wallets, "tw");
const categoryTable = alias(schema.categories, "c");

function selectTransactions() {
  return db
    .select({
      id: tx.id,
      type: tx.type,
      amount: tx.amount,
      occurredAt: tx.occurredAt,
      merchant: tx.merchant,
      description: tx.description,
      paymentMethod: tx.paymentMethod,
      reference: tx.reference,
      source: tx.source,
      receiptId: tx.receiptId,
      savingsGoalId: tx.savingsGoalId,
      walletId: tx.walletId,
      walletName: sourceWallet.name,
      walletColor: sourceWallet.color,
      transferWalletId: tx.transferWalletId,
      transferWalletName: destWallet.name,
      transferWalletColor: destWallet.color,
      categoryId: tx.categoryId,
      categoryName: categoryTable.name,
      categoryColor: categoryTable.color,
      categoryIcon: categoryTable.icon,
    })
    .from(tx)
    .leftJoin(sourceWallet, eq(sourceWallet.id, tx.walletId))
    .leftJoin(destWallet, eq(destWallet.id, tx.transferWalletId))
    .leftJoin(categoryTable, eq(categoryTable.id, tx.categoryId));
}

function mapRow(row: Record<string, unknown>): TransactionRow {
  return {
    id: row.id as string,
    type: row.type as TransactionType,
    savingsTransfer: Boolean(row.savingsGoalId),
    amount: row.amount as string,
    occurredAt: new Date(row.occurredAt as string),
    merchant: (row.merchant as string) ?? null,
    description: (row.description as string) ?? null,
    paymentMethod: (row.paymentMethod as string) ?? null,
    reference: (row.reference as string) ?? null,
    source: row.source as TransactionRow["source"],
    receiptId: (row.receiptId as string) ?? null,
    savingsGoalId: (row.savingsGoalId as string) ?? null,
    wallet: row.walletId
      ? {
          id: row.walletId as string,
          name: (row.walletName as string) ?? "—",
          color: (row.walletColor as string) ?? "#10b981",
        }
      : null,
    transferWallet: row.transferWalletId
      ? {
          id: row.transferWalletId as string,
          name: (row.transferWalletName as string) ?? "—",
          color: (row.transferWalletColor as string) ?? "#0ea5e9",
        }
      : null,
    category: row.categoryId
      ? {
          id: row.categoryId as string,
          name: (row.categoryName as string) ?? "Tanpa kategori",
          color: (row.categoryColor as string) ?? "#64748b",
          icon: (row.categoryIcon as string) ?? "tag",
        }
      : null,
  };
}

type TransactionType = TransactionRow["type"];

function buildConditions(userId: string, filters: TransactionFilters, timezone: string) {
  const conditions = [eq(tx.userId, userId)];

  if (filters.type) conditions.push(eq(tx.type, filters.type));
  if (filters.walletId) {
    const match = or(eq(tx.walletId, filters.walletId), eq(tx.transferWalletId, filters.walletId));
    if (match) conditions.push(match);
  }
  if (filters.categoryId) conditions.push(eq(tx.categoryId, filters.categoryId));

  const range = zonedDateRange(filters.from, filters.to, timezone);
  if (range.start) conditions.push(gte(tx.occurredAt, range.start));
  if (range.end) conditions.push(lte(tx.occurredAt, range.end));

  if (filters.minAmount !== undefined) conditions.push(gte(tx.amount, money(filters.minAmount).toFixed(2)));
  if (filters.maxAmount !== undefined) conditions.push(lte(tx.amount, money(filters.maxAmount).toFixed(2)));

  if (filters.search) {
    const term = `%${filters.search}%`;
    const search = or(ilike(tx.merchant, term), ilike(tx.description, term), ilike(tx.reference, term));
    if (search) conditions.push(search);
  }

  return and(...conditions);
}

export async function listTransactions(
  userId: string,
  filters: TransactionFilters,
  timezone = "Asia/Jakarta",
): Promise<{ items: TransactionRow[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(5, filters.pageSize ?? 20));
  const where = buildConditions(userId, filters, timezone);

  const orderBy =
    filters.sort === "date_asc"
      ? [asc(tx.occurredAt)]
      : filters.sort === "amount_desc"
        ? [desc(tx.amount), desc(tx.occurredAt)]
        : filters.sort === "amount_asc"
          ? [asc(tx.amount), desc(tx.occurredAt)]
          : [desc(tx.occurredAt), desc(tx.createdAt)];

  const rows = await selectTransactions()
    .where(where)
    .orderBy(...orderBy)
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(tx).where(where);

  return { items: rows.map((row) => mapRow(row as Record<string, unknown>)), total: count, page, pageSize };
}

export async function listAllTransactionsForExport(
  userId: string,
  filters: TransactionFilters,
  timezone = "Asia/Jakarta",
) {
  const rows = await selectTransactions()
    .where(buildConditions(userId, filters, timezone))
    .orderBy(desc(tx.occurredAt))
    .limit(5000);
  return rows.map((row) => mapRow(row as Record<string, unknown>));
}

export async function getTransaction(userId: string, id: string): Promise<TransactionRow> {
  const rows = await selectTransactions().where(and(eq(tx.id, id), eq(tx.userId, userId))).limit(1);
  if (!rows.length) throw notFound("Transaksi tidak ditemukan.");
  return mapRow(rows[0] as Record<string, unknown>);
}

type Executor = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

async function assertReferences(userId: string, input: TransactionInput, executor: Executor) {
  const walletIds = [input.walletId, input.transferWalletId].filter(Boolean) as string[];
  const wallets = await executor
    .select({ id: schema.wallets.id })
    .from(schema.wallets)
    .where(and(eq(schema.wallets.userId, userId), inArray(schema.wallets.id, walletIds)));

  if (wallets.length !== new Set(walletIds).size) {
    throw badRequest("Dompet tidak ditemukan atau bukan milik Anda.");
  }

  if (input.categoryId) {
    const [category] = await executor
      .select()
      .from(schema.categories)
      .where(and(eq(schema.categories.id, input.categoryId), eq(schema.categories.userId, userId)))
      .limit(1);
    if (!category) throw badRequest("Kategori tidak ditemukan.");
    if (input.type !== "transfer" && category.type !== input.type) {
      throw badRequest("Jenis kategori tidak sesuai dengan jenis transaksi.");
    }
  }

  if (input.receiptId) {
    const [receipt] = await executor
      .select({ id: schema.receipts.id })
      .from(schema.receipts)
      .where(and(eq(schema.receipts.id, input.receiptId), eq(schema.receipts.userId, userId)))
      .limit(1);
    if (!receipt) throw badRequest("Bukti transaksi tidak ditemukan.");
  }
}

export type CreateTransactionOptions = {
  timezone: string;
  source?: TransactionRow["source"];
  recurring?: { id: string; period: string };
  savingsGoalId?: string;
  executor?: Executor;
};

export async function createTransaction(
  userId: string,
  input: TransactionInput & { occurredAtInstant?: Date },
  options: CreateTransactionOptions,
) {
  const run = async (executor: Executor) => {
    await assertReferences(userId, input, executor);

    const [created] = await executor
      .insert(tx)
      .values({
        userId,
        type: input.type,
        amount: money(input.amount).toFixed(2),
        walletId: input.walletId,
        transferWalletId: input.type === "transfer" ? (input.transferWalletId ?? null) : null,
        categoryId: input.type === "transfer" ? null : (input.categoryId ?? null),
        merchant: input.merchant ?? null,
        description: input.description ?? null,
        occurredAt: input.occurredAtInstant ?? zonedToInstant(input.occurredAt, options.timezone),
        paymentMethod: input.paymentMethod ?? null,
        reference: input.reference ?? null,
        receiptId: input.receiptId ?? null,
        source: options.source ?? "manual",
        recurringId: options.recurring?.id ?? null,
        recurringPeriod: options.recurring?.period ?? null,
        savingsGoalId: options.savingsGoalId ?? null,
      })
      .returning();

    if (input.receiptId) {
      await executor
        .update(schema.receipts)
        .set({ status: "confirmed", updatedAt: new Date() })
        .where(and(eq(schema.receipts.id, input.receiptId), eq(schema.receipts.userId, userId)));
    }

    return created;
  };

  if (options.executor) return run(options.executor);
  return db.transaction(run);
}

export async function updateTransaction(userId: string, id: string, input: TransactionInput, timezone: string) {
  const existing = await getTransaction(userId, id);

  return db.transaction(async (trx) => {
    await assertReferences(userId, input, trx);

    const [updated] = await trx
      .update(tx)
      .set({
        type: input.type,
        amount: money(input.amount).toFixed(2),
        walletId: input.walletId,
        transferWalletId: input.type === "transfer" ? (input.transferWalletId ?? null) : null,
        categoryId: input.type === "transfer" ? null : (input.categoryId ?? null),
        merchant: input.merchant ?? null,
        description: input.description ?? null,
        occurredAt: zonedToInstant(input.occurredAt, timezone),
        paymentMethod: input.paymentMethod ?? null,
        reference: input.reference ?? null,
        updatedAt: new Date(),
      })
      .where(and(eq(tx.id, id), eq(tx.userId, userId)))
      .returning();

    if (existing.receiptId && existing.receiptId !== input.receiptId) {
      await trx
        .update(schema.receipts)
        .set({ status: "pending_review", updatedAt: new Date() })
        .where(eq(schema.receipts.id, existing.receiptId));
    }
    if (input.receiptId) {
      await trx.update(schema.receipts).set({ status: "confirmed" }).where(eq(schema.receipts.id, input.receiptId));
    }

    return updated;
  });
}

export async function deleteTransaction(userId: string, id: string) {
  const existing = await getTransaction(userId, id);
  await db.transaction(async (trx) => {
    await trx.delete(tx).where(and(eq(tx.id, id), eq(tx.userId, userId)));
    if (existing.receiptId) {
      await trx
        .update(schema.receipts)
        .set({ status: "pending_review", updatedAt: new Date() })
        .where(eq(schema.receipts.id, existing.receiptId));
    }
  });
}
