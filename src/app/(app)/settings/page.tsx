import { PageHeader } from "@/components/app/page-header";
import { SettingsPanel } from "@/components/settings/settings-panel";
import { requireOnboardedUser } from "@/lib/session";
import { listCategories } from "@/lib/services/categories";
import { getProfile, getSettings } from "@/lib/services/settings";

export const metadata = { title: "Pengaturan" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireOnboardedUser();
  const [settings, profile, categories] = await Promise.all([
    getSettings(user.id),
    getProfile(user.id),
    listCategories(user.id),
  ]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Sistem"
        title="Pengaturan"
        description="Profil, preferensi perhitungan, notifikasi, kategori, keamanan, dan data."
      />
      <SettingsPanel
        profileName={profile.fullName ?? user.name}
        email={user.email}
        settings={{
          currency: settings.currency,
          timezone: settings.timezone,
          theme: settings.theme,
          budgetWarningEnabled: settings.budgetWarningEnabled,
          billReminderEnabled: settings.billReminderEnabled,
          reportAvailableEnabled: settings.reportAvailableEnabled,
          savingsProgressEnabled: settings.savingsProgressEnabled,
        }}
        categories={categories.map((category) => ({
          id: category.id,
          name: category.name,
          type: category.type,
          color: category.color,
          isSystem: category.isSystem,
          usageCount: category.usageCount,
        }))}
      />
    </div>
  );
}
