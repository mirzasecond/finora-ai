import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { auth } from "@/lib/auth";
import { db, schema } from "@/lib/db";
import { ApiError } from "@/lib/errors";
import { bootstrapUser } from "@/lib/services/bootstrap";
import { eq } from "drizzle-orm";

export const getServerSession = cache(async () => {
  try {
    return await auth.api.getSession({ headers: await headers() });
  } catch {
    return null;
  }
});

export type AppUser = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  currency: string;
  timezone: string;
  theme: string;
  onboardingCompleted: boolean;
};

/** Session + profile/settings, provisioning defaults if they are missing. */
export const getViewer = cache(async (): Promise<{ user: typeof schema.users.$inferSelect } | null> => {
  const session = await getServerSession();
  if (!session?.user?.id) return null;
  return { user: session.user as typeof schema.users.$inferSelect };
});

export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  const session = await getServerSession();
  if (!session?.user?.id) return null;
  const userId = session.user.id;

  let [profile] = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId)).limit(1);
  let [settings] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId)).limit(1);

  if (!profile || !settings) {
    await bootstrapUser(userId, session.user.name);
    [profile] = await db.select().from(schema.profiles).where(eq(schema.profiles.userId, userId)).limit(1);
    [settings] = await db.select().from(schema.userSettings).where(eq(schema.userSettings.userId, userId)).limit(1);
  }

  return {
    id: userId,
    name: session.user.name ?? profile?.fullName ?? "Pengguna FINORA",
    email: session.user.email ?? "",
    image: session.user.image ?? null,
    currency: settings?.currency ?? profile?.currency ?? "IDR",
    timezone: settings?.timezone ?? profile?.timezone ?? "Asia/Jakarta",
    theme: settings?.theme ?? "dark",
    onboardingCompleted: profile?.onboardingCompleted ?? false,
  };
});

/** For server components / pages: redirects to /login when unauthenticated. */
export async function requireUser(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For server components in the authenticated shell. */
export async function requireOnboardedUser(): Promise<AppUser> {
  const user = await requireUser();
  if (!user.onboardingCompleted) redirect("/onboarding");
  return user;
}

/** For route handlers and server actions. */
export async function requireApiUser(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "Anda harus masuk terlebih dahulu.", { code: "UNAUTHORIZED" });
  return user;
}
