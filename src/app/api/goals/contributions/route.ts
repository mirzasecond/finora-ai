import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { addContribution, listContributions } from "@/lib/services/goals";
import { getSettings } from "@/lib/services/settings";
import { contributionSchema } from "@/lib/validation";

export const GET = route(async (request: Request) => {
  const user = await requireApiUser();
  const goalId = new URL(request.url).searchParams.get("goalId");
  if (!goalId) throw new Error("goalId wajib diisi.");
  return ok(await listContributions(user.id, goalId));
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const settings = await getSettings(user.id);
  const input = await parseBody(request, contributionSchema);
  return ok(await addContribution(user.id, input, settings.timezone), { status: 201 });
});
