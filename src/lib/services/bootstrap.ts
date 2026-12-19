import { db } from "@/lib/db";
import { DEFAULT_CATEGORIES } from "@/lib/finance/defaults";
import { schema } from "@/lib/db";

/**
 * Idempotently provisions everything a user needs before their first render:
 * profile, settings, and the default category taxonomy.
 */
export async function bootstrapUser(userId: string, name?: string | null): Promise<void> {
  await db.transaction(async (tx) => {
    await tx
      .insert(schema.profiles)
      .values({ userId, fullName: name ?? null })
      .onConflictDoNothing({ target: schema.profiles.userId });

    await tx
      .insert(schema.userSettings)
      .values({ userId })
      .onConflictDoNothing({ target: schema.userSettings.userId });

    await tx
      .insert(schema.categories)
      .values(
        DEFAULT_CATEGORIES.map((category) => ({
          userId,
          name: category.name,
          type: category.type,
          icon: category.icon,
          color: category.color,
          isSystem: true,
        })),
      )
      .onConflictDoNothing();
  });
}
