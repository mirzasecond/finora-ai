import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { updateAccountName, updateProfile } from "@/lib/services/settings";
import { profileSchema } from "@/lib/validation";

export const PATCH = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, profileSchema);
  const profile = await updateProfile(user.id, { fullName: input.fullName });
  await updateAccountName(user.id, input.fullName);
  return ok(profile);
});
