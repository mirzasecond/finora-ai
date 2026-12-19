import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { users } from "./auth";

export const walletType = pgEnum("wallet_type", [
  "cash",
  "bank",
  "ewallet",
  "credit",
  "savings",
  "investment",
  "other",
]);

export const transactionType = pgEnum("transaction_type", ["income", "expense", "transfer"]);
export const categoryType = pgEnum("category_type", ["income", "expense"]);
export const receiptStatus = pgEnum("receipt_status", [
  "pending_review",
  "confirmed",
  "discarded",
  "failed",
]);
export const transactionSource = pgEnum("transaction_source", ["manual", "scan", "recurring", "system"]);

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

const money = (name: string) => numeric(name, { precision: 18, scale: 2 });

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  fullName: text("full_name"),
  currency: text("currency").notNull().default("IDR"),
  timezone: text("timezone").notNull().default("Asia/Jakarta"),
  onboardingCompleted: boolean("onboarding_completed").notNull().default(false),
  onboardingStep: integer("onboarding_step").notNull().default(0),
  createdAt: timestamps.createdAt,
  updatedAt: timestamps.updatedAt,
});

export const wallets = pgTable(
  "wallets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: walletType("type").notNull().default("cash"),
    provider: text("provider"),
    openingBalance: money("opening_balance").notNull().default("0"),
    currency: text("currency").notNull().default("IDR"),
    color: text("color").notNull().default("#10b981"),
    icon: text("icon").notNull().default("wallet"),
    notes: text("notes"),
    isArchived: boolean("is_archived").notNull().default(false),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("wallets_user_id_idx").on(t.userId),
    uniqueIndex("wallets_user_name_unique").on(t.userId, t.name),
    check("wallets_opening_balance_check", sql`${t.openingBalance} >= 0`),
  ],
);

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    type: categoryType("type").notNull(),
    icon: text("icon").notNull().default("tag"),
    color: text("color").notNull().default("#64748b"),
    isSystem: boolean("is_system").notNull().default(false),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("categories_user_id_idx").on(t.userId),
    uniqueIndex("categories_user_name_type_unique").on(t.userId, t.name, t.type),
  ],
);

export const receipts = pgTable(
  "receipts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: receiptStatus("status").notNull().default("pending_review"),
    fileKey: text("file_key").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: text("sha256").notNull(),
    storageProvider: text("storage_provider").notNull().default("local"),
    aiModel: text("ai_model"),
    extraction: jsonb("extraction").$type<Record<string, unknown>>(),
    confidence: jsonb("confidence").$type<Record<string, number>>(),
    uncertainFields: jsonb("uncertain_fields").$type<string[]>(),
    duplicateOf: uuid("duplicate_of"),
    errorMessage: text("error_message"),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("receipts_user_id_idx").on(t.userId),
    index("receipts_sha256_idx").on(t.userId, t.sha256),
  ],
);

export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: transactionType("type").notNull(),
    amount: money("amount").notNull(),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id, { onDelete: "restrict" }),
    /** Destination wallet for `transfer` transactions only. */
    transferWalletId: uuid("transfer_wallet_id").references(() => wallets.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id").references(() => categories.id, { onDelete: "set null" }),
    merchant: text("merchant"),
    description: text("description"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    paymentMethod: text("payment_method"),
    reference: text("reference"),
    receiptId: uuid("receipt_id").references(() => receipts.id, { onDelete: "set null" }),
    source: transactionSource("source").notNull().default("manual"),
    recurringId: uuid("recurring_id"),
    recurringPeriod: date("recurring_period"),
    savingsGoalId: uuid("savings_goal_id"),
    createdAt: timestamps.createdAt,
    updatedAt: timestamps.updatedAt,
  },
  (t) => [
    index("transactions_user_occurred_idx").on(t.userId, t.occurredAt),
    index("transactions_user_type_idx").on(t.userId, t.type),
    index("transactions_wallet_idx").on(t.walletId),
    index("transactions_transfer_wallet_idx").on(t.transferWalletId),
    index("transactions_category_idx").on(t.categoryId),
    index("transactions_receipt_idx").on(t.receiptId),
    uniqueIndex("transactions_recurring_period_unique").on(t.recurringId, t.recurringPeriod),
    check("transactions_amount_positive", sql`${t.amount} > 0`),
    check(
      "transactions_transfer_shape",
      sql`(${t.type} = 'transfer' AND ${t.transferWalletId} IS NOT NULL AND ${t.walletId} <> ${t.transferWalletId})
          OR (${t.type} <> 'transfer' AND ${t.transferWalletId} IS NULL)`,
    ),
  ],
);
