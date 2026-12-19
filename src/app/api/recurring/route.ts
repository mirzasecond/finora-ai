import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createRecurring, deleteRecurring, listRecurring, updateRecurring } from "@/lib/services/recurring";
import { getSettings } from "@/lib/services/settings";
import { recurringSchema } from "@/lib/validation";

export const GET = route(async () => {
  const user = await requireApiUser();
  return ok(await listRecurring(user.id));
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, recurringSchema);
  return ok(await createRecurring(user.id, input), { status: 201 });
});

export const PATCH = route(async (request: Request) => {
  const user = await requireApiUser();
  const body = (await request.json()) as { id?: string } & Record<string, unknown>;
  if (!body.id) throw new Error("ID tagihan wajib diisi.");
  const { id, ...rest } = body;
  return ok(await updateRecurring(user.id, id, recurringSchema.partial().parse(rest)));
});

export const DELETE = route(async (request: Request) => {
  const user = await requireApiUser();
  const id = new URL(request.url).searchParams.get("id");
  if (!id) throw new Error("ID tagihan wajib diisi.");
  await deleteRecurring(user.id, id);
  return ok({ deleted: true });
});

export const PUT = route(async (request: Request) => {
  const user = await requireApiUser();
  await getSettings(user.id);
  const body = (await request.json()) as { id?: string };
  if (!body.id) throw new Error("ID tagihan wajib diisi.");
  const { generateRecurring } = await import("@/lib/services/recurring");
  const settings = await getSettings(user.id);
  return ok(await generateRecurring(user.id, body.id, settings.timezone));
});
