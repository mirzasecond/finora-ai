import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";

import { db, schema, type Executor } from "@/lib/db";
import { badRequest, conflict, notFound } from "@/lib/errors";
import { money } from "@/lib/money";
import type { WalletInput } from "@/lib/validation";

export type WalletView = {
  id: string;
  name: string;
  type: (typeof schema.wallets.$inferSelect)["type"];
  provider: string | null;
  openingBalance: string;
  balance: number;
  currency: string;
  color: string;
  icon: string;
  notes: string | null;
  isArchived: boolean;
  transactionCount: number;
  createdAt: Date;
};

type WalletRow = {
  id: string;
  name: string;
  type: WalletView["type"];
  provider: string | null;
  opening_balance: string;
  balance: string;
  currency: string;
  color: string;
  icon: string;
  notes: string | null;
  is_archived: boolean;
  tx_count: string;
  created_at: Date;
};

const balanceSql = sql`
  w.opening_balance + coalesce(sum(case
    when t.type = 'income'  and t.wallet_id = w.id then t.amount
    when t.type = 'expense' and t.wallet_id = w.id then -t.amount
    when t.type = 'transfer' and t.wallet_id = w.id then -t.amount
    when t.type = 'transfer' and t.transfer_wallet_id = w.id then t.amount
    else 0 end), 0)
`;

export async function listWalletsWithBalance(userId: string, executor: Executor = db): Promise<WalletView[]> {
  const result = await executor.execute(sql`
    select w.id, w.name, w.type, w.provider, w.opening_balance, w.currency, w.color, w.icon,
           w.notes, w.is_archived, w.created_at,
           count(t.id)::text as tx_count,
           (${balanceSql})::text as balance
    from wallets w
    left join transactions t
      on t.user_id = w.user_id and (t.wallet_id = w.id or t.transfer_wallet_id = w.id)
    where w.user_id = ${userId}
    group by w.id
    order by w.is_archived asc, w.created_at asc
  `);

  return (result.rows as unknown as WalletRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    provider: row.provider,
    openingBalance: row.opening_balance,
    balance: Number(row.balance),
    currency: row.currency,
    color: row.color,
    icon: row.icon,
    notes: row.notes,
    isArchived: row.is_archived,
    transactionCount: Number(row.tx_count),
    createdAt: row.created_at instanceof Date ? row.created_at : new Date(row.created_at),
  }));
}

export async function getTotalBalance(userId: string): Promise<number> {
  const wallets = await listWalletsWithBalance(userId);
  return wallets.filter((wallet) => !wallet.isArchived).reduce((acc, wallet) => acc + wallet.balance, 0);
}

export async function getWallet(userId: string, walletId: string) {
  const [wallet] = await db
    .select()
    .from(schema.wallets)
    .where(and(eq(schema.wallets.id, walletId), eq(schema.wallets.userId, userId)))
    .limit(1);
  if (!wallet) throw notFound("Dompet tidak ditemukan.");
  return wallet;
}

export async function createWallet(userId: string, input: WalletInput & { isSystem?: boolean }) {
  const existing = await db
    .select({ id: schema.wallets.id })
    .from(schema.wallets)
    .where(and(eq(schema.wallets.userId, userId), eq(schema.wallets.name, input.name)))
    .limit(1);
  if (existing.length) throw conflict(`Dompet dengan nama "${input.name}" sudah ada.`);

  const [wallet] = await db
    .insert(schema.wallets)
    .values({
      userId,
      name: input.name,
      type: input.type,
      provider: input.provider ?? null,
      openingBalance: money(input.openingBalance).toFixed(2),
      color: input.color,
      icon: input.icon,
      notes: input.notes ?? null,
    })
    .returning();
  return wallet;
}

export async function updateWallet(
  userId: string,
  walletId: string,
  input: Partial<WalletInput> & { isArchived?: boolean },
) {
  await getWallet(userId, walletId);
  if (input.name) {
    const duplicate = await db
      .select({ id: schema.wallets.id })
      .from(schema.wallets)
      .where(and(eq(schema.wallets.userId, userId), eq(schema.wallets.name, input.name)))
      .limit(1);
    if (duplicate.length && duplicate[0].id !== walletId) {
      throw conflict(`Dompet dengan nama "${input.name}" sudah ada.`);
    }
  }

  const [wallet] = await db
    .update(schema.wallets)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.type !== undefined ? { type: input.type } : {}),
      ...(input.provider !== undefined ? { provider: input.provider ?? null } : {}),
      ...(input.openingBalance !== undefined ? { openingBalance: money(input.openingBalance).toFixed(2) } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      ...(input.notes !== undefined ? { notes: input.notes ?? null } : {}),
      ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(schema.wallets.id, walletId), eq(schema.wallets.userId, userId)))
    .returning();
  return wallet;
}

export async function deleteWallet(userId: string, walletId: string) {
  await getWallet(userId, walletId);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.transactions)
    .where(
      and(
        eq(schema.transactions.userId, userId),
        sql`(${schema.transactions.walletId} = ${walletId} or ${schema.transactions.transferWalletId} = ${walletId})`,
      ),
    );

  if (count > 0) {
    throw badRequest(
      "Dompet ini memiliki transaksi. Arsipkan dompet atau hapus transaksinya terlebih dahulu agar riwayat keuangan tetap utuh.",
    );
  }

  await db.delete(schema.wallets).where(and(eq(schema.wallets.id, walletId), eq(schema.wallets.userId, userId)));
}

export async function ensureSavingsWallet(userId: string, executor: Executor = db) {
  const [existing] = await executor
    .select()
    .from(schema.wallets)
    .where(and(eq(schema.wallets.userId, userId), eq(schema.wallets.name, "Tabungan")))
    .limit(1);
  if (existing) return existing;
  const [created] = await executor
    .insert(schema.wallets)
    .values({
      userId,
      name: "Tabungan",
      type: "savings",
      openingBalance: "0.00",
      color: "#0ea5e9",
      icon: "piggy-bank",
      notes: "Dompet internal untuk kontribusi target tabungan.",
    })
    .returning();
  return created;
}

export async function listWalletsForSelect(userId: string, executor: Executor = db) {
  return executor
    .select({
      id: schema.wallets.id,
      name: schema.wallets.name,
      type: schema.wallets.type,
      color: schema.wallets.color,
      openingBalance: schema.wallets.openingBalance,
    })
    .from(schema.wallets)
    .where(and(eq(schema.wallets.userId, userId), eq(schema.wallets.isArchived, false)))
    .orderBy(asc(schema.wallets.createdAt));
}
