import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { getSettings, updateSettings } from "@/lib/services/settings";
import { settingsSchema } from "@/lib/validation";

export const GET = route(async () => {
  const user = await requireApiUser();
  return ok(await getSettings(user.id));
});

export const PATCH = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, settingsSchema.partial());
  return ok(await updateSettings(user.id, input));
});
