import { redirect } from "next/navigation";

import { MobileNav } from "@/components/app/mobile-nav";
import { Sidebar } from "@/components/app/sidebar";
import { Topbar } from "@/components/app/topbar";
import { getCurrentUser } from "@/lib/session";
import { unreadNotificationCount } from "@/lib/services/notifications";
import { runAutoGeneration } from "@/lib/services/recurring";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!user.onboardingCompleted) redirect("/onboarding");

  // Materialises due recurring rules (idempotent; unique per rule+period) and
  // evaluates notification thresholds. Failures never block rendering.
  await runAutoGeneration(user.id, user.timezone).catch((error) => {
    console.error("[layout] recurring generation failed", error);
  });

  const unread = await unreadNotificationCount(user.id).catch(() => 0);

  return (
    <div className="min-h-dvh bg-background">
      <Sidebar unread={unread} />
      <div className="flex min-h-dvh flex-col lg:pl-64">
        <Topbar name={user.name} email={user.email} unread={unread} />
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-24 pt-5 md:px-6 md:pb-10 md:pt-6">{children}</main>
      </div>
      <MobileNav unread={unread} />
    </div>
  );
}
