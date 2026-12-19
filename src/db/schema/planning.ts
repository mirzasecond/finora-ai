import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";
import { categories, transactions, wallets } from "./finance";

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};
const money = (name: string) => numeric(name, { precision: 18, scale: 2 });

export const budgets = pgTable(
  "budgets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
    amount: money("amount").notNull(),
    periodMonth: date("period_month").notNull(),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    uniqueIndex("budgets_user_category_period_unique").on(t.userId, t.categoryId, t.periodMonth),
    index("budgets_user_period_idx").on(t.userId, t.periodMonth),
    check("budgets_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const goalStatus = pgEnum("goal_status", ["active", "achieved", "archived"]);

export const savingsGoals = pgTable(
  "savings_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    targetAmount: money("target_amount").notNull(),
    targetDate: date("target_date"),
    description: text("description"),
    status: goalStatus("status").notNull().default("active"),
    color: text("color").notNull().default("#10b981"),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("savings_goals_user_idx").on(t.userId),
    check("savings_goals_target_positive", sql`${t.targetAmount} > 0`),
  ],
);

export const savingsContributions = pgTable(
  "savings_contributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => savingsGoals.id, { onDelete: "cascade" }),
    amount: money("amount").notNull(),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "restrict" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    note: text("note"),
    contributedAt: timestamp("contributed_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("savings_contributions_goal_idx").on(t.goalId),
    check("savings_contributions_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const recurrenceFrequency = pgEnum("recurrence_frequency", [
  "daily",
  "weekly",
  "monthly",
  "yearly",
]);
export const recurringType = pgEnum("recurring_type", ["income", "expense"]);

export const recurringTransactions = pgTable(
  "recurring_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: recurringType("type").notNull(),
    amount: money("amount").notNull(),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    merchant: text("merchant"),
    description: text("description"),
    frequency: recurrenceFrequency("frequency").notNull().default("monthly"),
    intervalCount: integer("interval_count").notNull().default(1),
    nextDueDate: date("next_due_date").notNull(),
    lastGeneratedDate: date("last_generated_date"),
    isActive: boolean("is_active").notNull().default(true),
    autoGenerate: boolean("auto_generate").notNull().default(false),
    reminderDays: integer("reminder_days").notNull().default(3),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("recurring_user_idx").on(t.userId),
    index("recurring_due_idx").on(t.userId, t.nextDueDate),
    check("recurring_amount_positive", sql`${t.amount} > 0`),
    check("recurring_interval_positive", sql`${t.intervalCount} > 0`),
  ],
);

export const debtDirection = pgEnum("debt_direction", ["payable", "receivable"]);
export const debtStatus = pgEnum("debt_status", ["open", "partial", "settled", "overdue"]);

export const debts = pgTable(
  "debts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    direction: debtDirection("direction").notNull(),
    counterparty: text("counterparty").notNull(),
    amount: money("amount").notNull(),
    dueDate: date("due_date"),
    description: text("description"),
    status: debtStatus("status").notNull().default("open"),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("debts_user_idx").on(t.userId, t.direction),
    check("debts_amount_positive", sql`${t.amount} > 0`),
  ],
);

export const debtPayments = pgTable(
  "debt_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    debtId: uuid("debt_id")
      .notNull()
      .references(() => debts.id, { onDelete: "cascade" }),
    amount: money("amount").notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true }).notNull().defaultNow(),
    walletId: uuid("wallet_id").references(() => wallets.id, { onDelete: "set null" }),
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    note: text("note"),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("debt_payments_debt_idx").on(t.debtId),
    check("debt_payments_amount_positive", sql`${t.amount} > 0`),
  ],
);
