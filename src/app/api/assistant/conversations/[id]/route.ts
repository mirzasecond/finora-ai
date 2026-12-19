import { ok, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { deleteConversation, getConversationMessages } from "@/lib/services/assistant";

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  return ok(await getConversationMessages(user.id, id));
});

export const DELETE = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  await deleteConversation(user.id, id);
  return ok({ deleted: true });
});
