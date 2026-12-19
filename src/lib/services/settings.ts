import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import type { z } from "zod";
import type { settingsSchema } from "@/lib/validation";

export type Settings = typeof schema.userSettings.$inferSelect;
export type Profile = typeof schema.profiles.$inferSelect;

export async function getSettings(userId: string): Promise<Settings> {
  const [settings] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId)).limit(1);
  if (settings) return settings;
  const [created] = await db.insert(schema.userSettings).values({ userId }).returning();
  return created;
}

export async function getProfile(userId: string): Promise<Profile> {
  const [profile] = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId)).limit(1);
  if (profile) return profile;
  const [created] = await db.insert(schema.profiles).values({ userId }).returning();
  return created;
}

export async function updateSettings(userId: string, input: Partial<z.infer<typeof settingsSchema>>) {
  await getSettings(userId);
  const [updated] = await db
    .update(schema.userSettings)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(schema.userSettings.userId, userId))
    .returning();
  if (input.currency || input.timezone) {
    await db
      .update(schema.profiles)
      .set({
        ...(input.currency ? { currency: input.currency } : {}),
        ...(input.timezone ? { timezone: input.timezone } : {}),
        updatedAt: new Date(),
      })
      .where(eq(schema.profiles.userId, userId));
  }
  return updated;
}

export async function updateProfile(userId: string, input: { fullName?: string; onboardingCompleted?: boolean }) {
  await getProfile(userId);
  const [updated] = await db
    .update(schema.profiles)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(schema.profiles.userId, userId))
    .returning();
  return updated;
}

export async function updateAccountName(userId: string, name: string) {
  const [updated] = await db
    .update(schema.users)
    .set({ name, updatedAt: new Date() })
    .where(eq(schema.users.id, userId))
    .returning();
  return updated;
}

/** Full, portable backup of everything the user owns. */
export async function exportUserData(userId: string) {
  const [
    profile,
    settings,
    wallets,
    categories,
    transactions,
    receipts,
    budgets,
    goals,
    contributions,
    recurring,
    debts,
    payments,
    notifications,
    conversations,
    messages,
  ] = await Promise.all([
    db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId)),
    db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId)),
    db.select().from(schema.wallets).where(eq(schema.wallets.userId, userId)),
    db.select().from(schema.categories).where(eq(schema.categories.userId, userId)),
    db.select().from(schema.transactions).where(eq(schema.transactions.userId, userId)),
    db.select().from(schema.receipts).where(eq(schema.receipts.userId, userId)),
    db.select().from(schema.budgets).where(eq(schema.budgets.userId, userId)),
    db.select().from(schema.savingsGoals).where(eq(schema.savingsGoals.userId, userId)),
    db.select().from(schema.savingsContributions).where(eq(schema.savingsContributions.userId, userId)),
    db.select().from(schema.recurringTransactions).where(eq(schema.recurringTransactions.userId, userId)),
    db.select().from(schema.debts).where(eq(schema.debts.userId, userId)),
    db.select().from(schema.debtPayments).where(eq(schema.debtPayments.userId, userId)),
    db.select().from(schema.notifications).where(eq(schema.notifications.userId, userId)),
    db.select().from(schema.aiConversations).where(eq(schema.aiConversations.userId, userId)),
    db.select().from(schema.aiMessages).where(eq(schema.aiMessages.userId, userId)),
  ]);

  return {
    app: "FINORA AI",
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: profile[0] ?? null,
    settings: settings[0] ?? null,
    wallets,
    categories,
    transactions,
    receipts,
    budgets,
    goals,
    contributions,
    recurring,
    debts,
    payments,
    notifications,
    conversations,
    messages,
  };
}
