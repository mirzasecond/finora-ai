import "server-only";

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { badRequest, conflict, notFound } from "@/lib/errors";
import type { z } from "zod";
import type { categoryInputSchema } from "@/lib/validation";

export type CategoryView = {
  id: string;
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
  isSystem: boolean;
  usageCount: number;
};

export async function listCategories(userId: string, type?: "income" | "expense"): Promise<CategoryView[]> {
  const result = await db.execute(sql`
    select c.id, c.name, c.type, c.icon, c.color, c.is_system,
      (select count(*) from transactions t where t.category_id = c.id) as usage_count
    from categories c
    where c.user_id = ${userId}::uuid ${type ? sql`and c.type = ${type}` : sql``}
    order by c.type desc, c.name asc
  `);

  return (result.rows as unknown as Array<Record<string, unknown>>).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    type: row.type as CategoryView["type"],
    icon: row.icon as string,
    color: row.color as string,
    isSystem: Boolean(row.is_system),
    usageCount: Number(row.usage_count ?? 0),
  }));
}

export async function createCategory(userId: string, input: z.infer<typeof categoryInputSchema>) {
  const [existing] = await db
    .select({ id: schema.categories.id })
    .from(schema.categories)
    .where(
      and(
        eq(schema.categories.userId, userId),
        eq(schema.categories.name, input.name),
        eq(schema.categories.type, input.type),
      ),
    )
    .limit(1);
  if (existing) throw conflict("Kategori dengan nama tersebut sudah ada.");

  const [created] = await db
    .insert(schema.categories)
    .values({ userId, name: input.name, type: input.type, icon: input.icon, color: input.color })
    .returning();
  return created;
}

export async function updateCategory(userId: string, id: string, input: Partial<z.infer<typeof categoryInputSchema>>) {
  const [category] = await db
    .select()
    .from(schema.categories)
    .where(and(eq(schema.categories.id, id), eq(schema.categories.userId, userId)))
    .limit(1);
  if (!category) throw notFound("Kategori tidak ditemukan.");

  const [updated] = await db
    .update(schema.categories)
    .set({
      ...(input.name ? { name: input.name } : {}),
      ...(input.icon ? { icon: input.icon } : {}),
      ...(input.color ? { color: input.color } : {}),
      updatedAt: new Date(),
    })
    .where(eq(schema.categories.id, id))
    .returning();
  return updated;
}

export async function deleteCategory(userId: string, id: string) {
  const [category] = await db
    .select()
    .from(schema.categories)
    .where(and(eq(schema.categories.id, id), eq(schema.categories.userId, userId)))
    .limit(1);
  if (!category) throw notFound("Kategori tidak ditemukan.");

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(schema.transactions)
    .where(and(eq(schema.transactions.userId, userId), eq(schema.transactions.categoryId, id)));

  if (Number(count) > 0) {
    throw badRequest("Kategori sudah dipakai transaksi. Kategori tidak dapat dihapus agar riwayat tetap konsisten.");
  }

  await db.delete(schema.categories).where(eq(schema.categories.id, id));
}

export async function findCategoryByName(userId: string, name: string, type: "income" | "expense") {
  const [category] = await db
    .select()
    .from(schema.categories)
    .where(
      and(eq(schema.categories.userId, userId), eq(schema.categories.type, type), eq(schema.categories.name, name)),
    )
    .limit(1);
  return category ?? null;
}

export async function categoryOptions(userId: string) {
  const categories = await listCategories(userId);
  return {
    expense: categories.filter((category) => category.type === "expense"),
    income: categories.filter((category) => category.type === "income"),
  };
}
