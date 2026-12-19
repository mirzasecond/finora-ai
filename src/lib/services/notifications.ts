import "server-only";

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { formatIDR } from "@/lib/money";
import { currentMonth, isoDay, recentMonths } from "@/lib/time";
import { getBudgetsWithSpent } from "@/lib/services/analytics";
import { upcomingBills } from "@/lib/services/recurring";

export type NotificationView = {
  id: string;
  type: (typeof schema.notifications.$inferSelect)["type"];
  severity: (typeof schema.notifications.$inferSelect)["severity"];
  title: string;
  body: string;
  actionUrl: string | null;
  isRead: boolean;
  createdAt: Date;
};

type NewNotification = {
  userId: string;
  type: NotificationView["type"];
  severity: NotificationView["severity"];
  title: string;
  body: string;
  actionUrl?: string | null;
  dedupeKey?: string | null;
};

export async function createNotification(input: NewNotification) {
  await db
    .insert(schema.notifications)
    .values({
      userId: input.userId,
      type: input.type,
      severity: input.severity,
      title: input.title,
      body: input.body,
      actionUrl: input.actionUrl ?? null,
      dedupeKey: input.dedupeKey ?? null,
    })
    .onConflictDoNothing();
}

export async function listNotifications(userId: string, limit = 50): Promise<NotificationView[]> {
  const rows = await db
    .select()
    .from(schema.notifications)
    .where(eq(schema.notifications.userId, userId))
    .orderBy(desc(schema.notifications.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    id: row.id,
    type: row.type,
    severity: row.severity,
    title: row.title,
    body: row.body,
    actionUrl: row.actionUrl,
    isRead: row.isRead,
    createdAt: row.createdAt,
  }));
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.notifications)
    .where(and(eq(schema.notifications.userId, userId), eq(schema.notifications.isRead, false)));
  return Number(count ?? 0);
}

export async function markNotificationRead(userId: string, id: string) {
  await db
    .update(schema.notifications)
    .set({ isRead: true })
    .where(and(eq(schema.notifications.id, id), eq(schema.notifications.userId, userId)));
}

export async function markAllNotificationsRead(userId: string) {
  await db.update(schema.notifications).set({ isRead: true }).where(eq(schema.notifications.userId, userId));
}

export async function deleteNotification(userId: string, id: string) {
  await db
    .delete(schema.notifications)
    .where(and(eq(schema.notifications.id, id), eq(schema.notifications.userId, userId)));
}

/**
 * Evaluates budgets, upcoming bills and monthly reports, then persists any
 * notification that has not been raised before (dedupeKey is unique per user).
 */
export async function syncNotifications(userId: string, options: { budgetWarning: boolean; billReminder: boolean; reportAvailable: boolean; savingsProgress: boolean }) {
  const range = currentMonth();
  const today = isoDay();

  if (options.budgetWarning) {
    const budgets = await getBudgetsWithSpent(userId, range);
    for (const budget of budgets) {
      if (budget.progress >= 70) {
        const severity = budget.progress >= 100 ? "critical" : budget.progress >= 90 ? "critical" : "warning";
        const title =
          budget.progress >= 100
            ? `Anggaran ${budget.categoryName} terlampaui`
            : `Anggaran ${budget.categoryName} hampir habis`;
        const body =
          budget.progress >= 100
            ? `Pengeluaran ${formatIDR(budget.spent)} melebihi anggaran ${formatIDR(budget.amount)} (${budget.progress}%).`
            : `Kamu sudah memakai ${budget.progress}% dari anggaran ${budget.categoryName} (${formatIDR(budget.spent)} dari ${formatIDR(budget.amount)}).`;
        await createNotification({
          userId,
          type: budget.progress >= 100 ? "budget_exceeded" : "budget_warning",
          severity,
          title,
          body,
          actionUrl: "/budgets",
          dedupeKey: `budget:${budget.id}:${range.key}:${budget.status}`,
        });
      }
    }
  }

  if (options.billReminder) {
    const bills = await upcomingBills(userId, 30);
    for (const bill of bills) {
      if (bill.daysUntilDue <= bill.reminderDays) {
        await createNotification({
          userId,
          type: "upcoming_bill",
          severity: bill.daysUntilDue < 0 ? "critical" : "warning",
          title: `Tagihan ${bill.name} ${bill.daysUntilDue < 0 ? "terlewat" : "jatuh tempo"}`,
          body:
            bill.daysUntilDue < 0
              ? `${formatIDR(bill.amount)} sudah melewati tanggal ${bill.nextDueDate}.`
              : `${formatIDR(bill.amount)} jatuh tempo ${bill.nextDueDate} (${bill.daysUntilDue} hari lagi).`,
          actionUrl: "/recurring",
          dedupeKey: `bill:${bill.id}:${bill.nextDueDate}`,
        });
      }
    }
  }

  if (options.reportAvailable) {
    const previous = recentMonths(2)[0];
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(schema.transactions)
      .where(
        and(
          eq(schema.transactions.userId, userId),
          sql`${schema.transactions.occurredAt} >= ${previous.start} and ${schema.transactions.occurredAt} <= ${previous.end}`,
        ),
      );
    if (count > 0) {
      await createNotification({
        userId,
        type: "monthly_report",
        severity: "info",
        title: `Laporan ${previous.label} tersedia`,
        body: `Ringkasan keuangan ${previous.label} sudah siap kamu lihat.`,
        actionUrl: `/reports?month=${previous.key}`,
        dedupeKey: `report:${previous.key}`,
      });
    }
  }

  if (options.savingsProgress) {
    const goals = await db
      .select()
      .from(schema.savingsGoals)
      .where(and(eq(schema.savingsGoals.userId, userId), eq(schema.savingsGoals.status, "achieved")));
    for (const goal of goals) {
      await createNotification({
        userId,
        type: "savings_progress",
        severity: "success",
        title: `Target ${goal.name} tercapai!`,
        body: `Selamat! Target tabungan ${formatIDR(goal.targetAmount)} sudah terkumpul penuh.`,
        actionUrl: "/goals",
        dedupeKey: `goal:${goal.id}:achieved`,
      });
    }
  }

  void today;
}
