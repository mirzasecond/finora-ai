import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createDebt, debtSummary, deleteDebt, listDebts, updateDebt } from "@/lib/services/debts";
import { debtSchema } from "@/lib/validation";

export const GET = route(async () => {
  const user = await requireApiUser();
  const [debts, summary] = await Promise.all([listDebts(user.id), debtSummary(user.id)]);
  return ok({ debts, summary });
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, debtSchema);
  return ok(await createDebt(user.id, input), { status: 201 });
});

export const PATCH = route(async (request: Request) => {
  const user = await requireApiUser();
  const body = (await request.json()) as { id?: string } & Record<string, unknown>;
  if (!body.id) throw new Error("ID wajib diisi.");
  const { id, ...rest } = body;
  return ok(await updateDebt(user.id, id, debtSchema.partial().parse(rest)));
});

export const DELETE = route(async (request: Request) => {
  const user = await requireApiUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new Error("ID wajib diisi.");
  await deleteDebt(user.id, id);
  return ok({ deleted: true });
});
