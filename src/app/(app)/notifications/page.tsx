import Link from "next/link";
import { Bell, BellOff, CalendarClock, ChartPie, PiggyBank, Receipt, Sparkles, TrendingUp } from "lucide-react";

import { PageHeader } from "@/components/app/page-header";
import { NotificationActions, NotificationRowActions } from "@/components/notifications/notification-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { requireOnboardedUser } from "@/lib/session";
import { formatDateTimeID } from "@/lib/time";
import { listNotifications, unreadNotificationCount, syncNotifications } from "@/lib/services/notifications";
import { getSettings } from "@/lib/services/settings";

export const metadata = { title: "Notifikasi" };
export const dynamic = "force-dynamic";

const ICONS = {
  budget_warning: ChartPie,
  budget_exceeded: ChartPie,
  upcoming_bill: CalendarClock,
  savings_progress: PiggyBank,
  monthly_report: Receipt,
  transaction_saved: Receipt,
  unusual_spending: TrendingUp,
  debt_reminder: CalendarClock,
  system: Sparkles,
} as const;

export default async function NotificationsPage() {
  const user = await requireOnboardedUser();
  const settings = await getSettings(user.id);

  await syncNotifications(user.id, {
    budgetWarning: settings.budgetWarningEnabled,
    billReminder: settings.billReminderEnabled,
    reportAvailable: settings.reportAvailableEnabled,
    savingsProgress: settings.savingsProgressEnabled,
  }).catch(() => undefined);

  const [items, unread] = await Promise.all([listNotifications(user.id, 80), unreadNotificationCount(user.id)]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Kelola"
        title="Notifikasi"
        description="Peringatan anggaran, tagihan mendatang, dan kabar laporan bulanan. Preferensi dapat diatur di Pengaturan."
        actions={
          <>
            <Badge tone={unread ? "warning" : "neutral"}>{unread} belum dibaca</Badge>
            <NotificationActions unread={unread} />
          </>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title="Belum ada notifikasi"
          description="Peringatan akan muncul di sini ketika anggaran mendekati batas atau ada tagihan mendatang."
          action={{ label: "Atur preferensi", href: "/settings#notifikasi" }}
        />
      ) : (
        <Card className="divide-y divide-border">
          {items.map((notification) => {
            const Icon = ICONS[notification.type] ?? Bell;
            const tone =
              notification.severity === "critical"
                ? "text-danger bg-danger-soft"
                : notification.severity === "warning"
                  ? "text-warning bg-warning-soft"
                  : notification.severity === "success"
                    ? "text-accent bg-accent-soft"
                    : "text-info bg-info-soft";
            return (
              <div key={notification.id} className={`flex items-start gap-3 px-4 py-3 ${notification.isRead ? "opacity-70" : ""}`}>
                <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg ${tone}`}>
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[12.5px] font-medium text-foreground">{notification.title}</p>
                    {!notification.isRead ? <span className="size-1.5 rounded-full bg-accent" aria-label="Belum dibaca" /> : null}
                  </div>
                  <p className="text-[11px] leading-relaxed text-muted">{notification.body}</p>
                  <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-dim">
                    <span>{formatDateTimeID(notification.createdAt)}</span>
                    {notification.actionUrl ? (
                      <Link href={notification.actionUrl} className="text-accent hover:underline">
                        Lihat
                      </Link>
                    ) : null}
                  </div>
                </div>
                <NotificationRowActions id={notification.id} isRead={notification.isRead} />
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
}
