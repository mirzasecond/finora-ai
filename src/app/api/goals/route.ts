import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createGoal, deleteGoal, listGoals, updateGoal } from "@/lib/services/goals";
import { savingsGoalSchema } from "@/lib/validation";

export const GET = route(async () => {
  const user = await requireApiUser();
  return ok(await listGoals(user.id));
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, savingsGoalSchema);
  return ok(await createGoal(user.id, input), { status: 201 });
});

export const PATCH = route(async (request: Request) => {
  const user = await requireApiUser();
  const body = (await request.json()) as { id?: string } & Record<string, unknown>;
  if (!body.id) throw new Error("ID target wajib diisi.");
  const { id, ...rest } = body;
  const input = savingsGoalSchema.partial().parse(rest);
  return ok(await updateGoal(user.id, id, input));
});

export const DELETE = route(async (request: Request) => {
  const user = await requireApiUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new Error("ID target wajib diisi.");
  await deleteGoal(user.id, id);
  return ok({ deleted: true });
});
