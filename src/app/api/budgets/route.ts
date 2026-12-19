import { db } from "@/lib/db";
import { schema } from "@/lib/db";
import { and, eq } from "drizzle-orm";

import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createBudget, deleteBudget, listBudgets, updateBudget } from "@/lib/services/budgets";
import { getSettings } from "@/lib/services/settings";
import { currentMonth, parseMonthKey } from "@/lib/time";
import { budgetSchema } from "@/lib/validation";
import { badRequest } from "@/lib/errors";

export const GET = route(async (request: Request) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const month = new URL(request.url).searchParams.get("month");
  const range = month ? parseMonthKey(month, settings.timezone) : currentMonth(settings.timezone);
  return ok(await listBudgets(user.id, range));
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, budgetSchema);
  return ok(await createBudget(user.id, input), { status: 201 });
});

export const PATCH = route(async (request: Request) => {
  const user = await requireApiUser();
  const body = (await request.json()) as { id?: string; amount?: string | number };
  if (!body.id) throw badRequest("ID anggaran wajib diisi.");
  if (body.amount === undefined) throw badRequest("Nominal anggaran wajib diisi.");
  return ok(await updateBudget(user.id, body.id, body.amount));
});

export const DELETE = route(async (request: Request) => {
  const user = await requireApiUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw badRequest("ID anggaran wajib diisi.");
  await deleteBudget(user.id, id);
  return ok({ deleted: true });
});

export async function budgetExists(userId: string, id: string) {
  const [row] = await db
    .select({ id: schema.budgets.id })
    .from(schema.budgets)
    .where(and(eq(schema.budgets.id, id), eq(schema.budgets.userId, userId)))
    .limit(1);
  return Boolean(row);
}
