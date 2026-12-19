/**
 * Database-level financial correctness tests.
 *
 * These run against a real PostgreSQL database (DATABASE_URL). Every test
 * creates its own account and cleans up afterwards, so they never touch other
 * users' data.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, sql } from "drizzle-orm";

import { db, pool, schema } from "@/lib/db";
import { getPeriodSummary } from "@/lib/services/analytics";
import { bootstrapUser } from "@/lib/services/bootstrap";
import { addContribution, createGoal, listGoals } from "@/lib/services/goals";
import {
  createTransaction,
  deleteTransaction,
  listTransactions,
  updateTransaction,
} from "@/lib/services/transactions";
import { createWallet, getTotalBalance, listWalletsWithBalance } from "@/lib/services/wallets";
import { createBudget, listBudgets } from "@/lib/services/budgets";
import { generateRecurring, createRecurring } from "@/lib/services/recurring";
import { monthRange } from "@/lib/time";
import { money } from "@/lib/money";

const TZ = "Asia/Jakarta";
const RANGE = monthRange(2026, 12, TZ);

let userId: string;
let bcaId: string;
let cashId: string;
let expenseCategoryId: string;
let incomeCategoryId: string;

async function createAccount(email: string) {
  const [user] = await db.insert(schema.users).values({ name: "Ledger Tester", email }).returning();
  await bootstrapUser(user.id, "Ledger Tester");
  return user.id;
}

async function wallets() {
  const list = await listWalletsWithBalance(userId);
  return {
    bca: list.find((wallet) => wallet.id === bcaId)?.balance ?? 0,
    cash: list.find((wallet) => wallet.id === cashId)?.balance ?? 0,
    tabungan: list.find((wallet) => wallet.name === "Tabungan")?.balance ?? 0,
    total: await getTotalBalance(userId),
  };
}

beforeAll(async () => {
  userId = await createAccount(`ledger-${Date.now()}@finora.test`);

  const bca = await createWallet(userId, {
    name: "BCA",
    type: "bank",
    provider: "BCA",
    openingBalance: money("1000000"),
    color: "#0ea5e9",
    icon: "landmark",
  });
  const cash = await createWallet(userId, {
    name: "Dompet Tunai",
    type: "cash",
    provider: null,
    openingBalance: money("100000"),
    color: "#10b981",
    icon: "wallet",
  });
  bcaId = bca.id;
  cashId = cash.id;

  const categories = await db.select().from(schema.categories).where(eq(schema.categories.userId, userId));
  expenseCategoryId = categories.find((category) => category.type === "expense")!.id;
  incomeCategoryId = categories.find((category) => category.type === "income")!.id;
});

afterAll(async () => {
  await db.delete(schema.users).where(eq(schema.users.id, userId));
  await pool.end();
});

describe("ledger accounting", () => {
  it("starts with opening balances", async () => {
    const balances = await wallets();
    expect(balances.bca).toBe(1_000_000);
    expect(balances.cash).toBe(100_000);
    expect(balances.total).toBe(1_100_000);
  });

  it("income increases the wallet balance", async () => {
    await createTransaction(
      userId,
      {
        type: "income",
        amount: money("500000"),
        walletId: bcaId,
        transferWalletId: null,
        categoryId: incomeCategoryId,
        merchant: "Klien",
        description: null,
        occurredAt: "2026-12-05T09:00",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );
    expect((await wallets()).bca).toBe(1_500_000);
  });

  it("expense reduces the wallet balance", async () => {
    await createTransaction(
      userId,
      {
        type: "expense",
        amount: money("50000"),
        walletId: bcaId,
        transferWalletId: null,
        categoryId: expenseCategoryId,
        merchant: "Indomaret",
        description: null,
        occurredAt: "2026-12-06T18:30",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );
    expect((await wallets()).bca).toBe(1_450_000);
  });

  it("transfers move money without touching income or expenses", async () => {
    const before = await wallets();
    const beforeSummary = await getPeriodSummary(userId, RANGE.start, RANGE.end);

    await createTransaction(
      userId,
      {
        type: "transfer",
        amount: money("200000"),
        walletId: bcaId,
        transferWalletId: cashId,
        categoryId: null,
        merchant: null,
        description: "Tarik tunai",
        occurredAt: "2026-12-07T10:00",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );

    const after = await wallets();
    const afterSummary = await getPeriodSummary(userId, RANGE.start, RANGE.end);

    expect(after.bca).toBe(before.bca - 200_000);
    expect(after.cash).toBe(before.cash + 200_000);
    expect(after.total).toBe(before.total);
    expect(afterSummary.income).toBe(beforeSummary.income);
    expect(afterSummary.expense).toBe(beforeSummary.expense);
  });

  it("editing a transaction recalculates balances", async () => {
    const created = await createTransaction(
      userId,
      {
        type: "expense",
        amount: money("30000"),
        walletId: cashId,
        transferWalletId: null,
        categoryId: expenseCategoryId,
        merchant: "Warung",
        description: null,
        occurredAt: "2026-12-08T12:00",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );
    const before = (await wallets()).cash;
    expect(before).toBe(300_000 - 30_000);

    await updateTransaction(
      userId,
      created.id,
      {
        type: "expense",
        amount: money("120000"),
        walletId: cashId,
        transferWalletId: null,
        categoryId: expenseCategoryId,
        merchant: "Warung",
        description: null,
        occurredAt: "2026-12-08T12:00",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      TZ,
    );

    expect((await wallets()).cash).toBe(before - 90_000);
  });

  it("deleting a transaction reverses its impact", async () => {
    const before = await wallets();
    const created = await createTransaction(
      userId,
      {
        type: "expense",
        amount: money("75000"),
        walletId: bcaId,
        transferWalletId: null,
        categoryId: expenseCategoryId,
        merchant: "Apotek",
        description: null,
        occurredAt: "2026-12-09T09:00",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );
    const afterCreate = await wallets();
    expect(afterCreate.bca).toBe(before.bca - 75_000);

    await deleteTransaction(userId, created.id);
    expect((await wallets()).bca).toBe(before.bca);
  });

  it("rejects a transfer to the same wallet", async () => {
    await expect(
      createTransaction(
        userId,
        {
          type: "transfer",
          amount: money("1000"),
          walletId: bcaId,
          transferWalletId: bcaId,
          categoryId: null,
          merchant: null,
          description: null,
          occurredAt: "2026-12-10T10:00",
          paymentMethod: null,
          reference: null,
          receiptId: null,
        },
        { timezone: TZ },
      ),
    ).rejects.toThrow();
  });

  it("refuses to write against a wallet owned by another account", async () => {
    const otherUserId = await createAccount(`outsider-${Date.now()}@finora.test`);
    const foreignWallet = await createWallet(otherUserId, {
      name: "Milik Akun Lain",
      type: "cash",
      provider: null,
      openingBalance: money("0"),
      color: "#10b981",
      icon: "wallet",
    });

    await expect(
      createTransaction(
        userId,
        {
          type: "expense",
          amount: money("1000"),
          walletId: foreignWallet.id,
          transferWalletId: null,
          categoryId: expenseCategoryId,
          merchant: "Akses lintas akun",
          description: null,
          occurredAt: "2026-12-10T10:00",
          paymentMethod: null,
          reference: null,
          receiptId: null,
        },
        { timezone: TZ },
      ),
    ).rejects.toThrow(/bukan milik Anda/i);

    const foreignBalances = await listWalletsWithBalance(otherUserId);
    expect(foreignBalances[0].balance).toBe(0);

    await db.delete(schema.users).where(eq(schema.users.id, otherUserId));
  });

  it("respects Asia/Jakarta month boundaries", async () => {
    // 23:30 WIB on 31 December 2026 == 16:30 UTC — inside December.
    await createTransaction(
      userId,
      {
        type: "expense",
        amount: money("10000"),
        walletId: cashId,
        transferWalletId: null,
        categoryId: expenseCategoryId,
        merchant: "Akhir bulan",
        description: null,
        occurredAt: "2026-12-31T23:30",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );
    // 00:30 WIB on 1 January 2027 == 17:30 UTC on 31 December — outside December.
    await createTransaction(
      userId,
      {
        type: "expense",
        amount: money("20000"),
        walletId: cashId,
        transferWalletId: null,
        categoryId: expenseCategoryId,
        merchant: "Awal tahun",
        description: null,
        occurredAt: "2027-01-01T00:30",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );

    const december = await getPeriodSummary(userId, RANGE.start, RANGE.end);
    const january = await getPeriodSummary(userId, monthRange(2027, 1, TZ).start, monthRange(2027, 1, TZ).end);

    // 50.000 Indomaret + 120.000 Warung (setelah diedit) + 10.000 akhir bulan
    expect(december.expense).toBe(180_000);
    expect(january.expense).toBe(20_000);

    const { items } = await listTransactions(userId, { from: "2026-12-01", to: "2026-12-31", type: "expense" }, TZ);
    expect(items.some((item) => item.merchant === "Awal tahun")).toBe(false);
    expect(items.some((item) => item.merchant === "Akhir bulan")).toBe(true);
  });

  it("keeps budget progress in sync with confirmed transactions", async () => {
    await createBudget(userId, { categoryId: expenseCategoryId, amount: money("500000"), periodMonth: "2026-12" });
    const budgets = await listBudgets(userId, RANGE);
    const budget = budgets.find((item) => item.categoryId === expenseCategoryId);
    expect(budget).toBeDefined();
    expect(budget!.spent).toBe(180_000);
    expect(budget!.progress).toBe(36);
    expect(budget!.remaining).toBe(320_000);

    await createTransaction(
      userId,
      {
        type: "expense",
        amount: money("400000"),
        walletId: bcaId,
        transferWalletId: null,
        categoryId: expenseCategoryId,
        merchant: "Belanja besar",
        description: null,
        occurredAt: "2026-12-15T14:00",
        paymentMethod: null,
        reference: null,
        receiptId: null,
      },
      { timezone: TZ },
    );

    const after = await listBudgets(userId, RANGE);
    const updated = after.find((item) => item.categoryId === expenseCategoryId)!;
    expect(updated.spent).toBe(580_000);
    expect(updated.progress).toBe(116);
    expect(updated.status).toBe("exceeded");
  });

  it("records savings contributions as internal transfers", async () => {
    const before = await wallets();
    const goal = await createGoal(userId, {
      name: "Dana Darurat",
      targetAmount: money("1000000"),
      targetDate: null,
      description: null,
      color: "#10b981",
    });

    await addContribution(userId, { goalId: goal.id, amount: money("150000"), walletId: bcaId, note: null }, TZ);

    const after = await wallets();
    expect(after.bca).toBe(before.bca - 150_000);
    expect(after.tabungan).toBe(before.tabungan + 150_000);
    expect(after.total).toBe(before.total);

    const goals = await listGoals(userId);
    expect(goals.find((item) => item.id === goal.id)!.saved).toBe(150_000);
  });

  it("generates recurring transactions at most once per period", async () => {
    const rule = await createRecurring(userId, {
      name: "Netflix",
      type: "expense",
      amount: money("186000"),
      walletId: bcaId,
      categoryId: expenseCategoryId,
      merchant: "Netflix",
      description: null,
      frequency: "monthly",
      intervalCount: 1,
      nextDueDate: "2026-12-01",
      autoGenerate: false,
      isActive: true,
      reminderDays: 3,
    });

    const first = await generateRecurring(userId, rule.id, TZ, "2026-12-31");
    const second = await generateRecurring(userId, rule.id, TZ, "2026-12-31");

    expect(first.created.length).toBe(1);
    expect(second.created.length).toBe(0);

    const counts = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.transactions)
      .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.recurringId, rule.id)));
    expect(Number(counts[0].count)).toBe(1);
  });
});
