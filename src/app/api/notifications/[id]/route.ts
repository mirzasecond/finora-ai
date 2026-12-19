import { ok, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { deleteNotification, markNotificationRead } from "@/lib/services/notifications";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  await markNotificationRead(user.id, id);
  return ok({ read: true });
});

export const DELETE = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  await deleteNotification(user.id, id);
  return ok({ deleted: true });
});
