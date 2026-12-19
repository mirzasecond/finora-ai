import { ok, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createConversation, listConversations } from "@/lib/services/assistant";

export const GET = route(async () => {
  const user = await requireApiUser();
  return ok(await listConversations(user.id));
});

export const POST = route(async () => {
  const user = await requireApiUser();
  return ok(await createConversation(user.id), { status: 201 });
});
