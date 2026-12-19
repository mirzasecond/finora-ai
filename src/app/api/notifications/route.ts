import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { markAllNotificationsRead, listNotifications, unreadNotificationCount } from "@/lib/services/notifications";
import { z } from "zod";

export const GET = route(async () => {
  const user = await requireApiUser();
  const [items, unread] = await Promise.all([listNotifications(user.id), unreadNotificationCount(user.id)]);
  return ok({ items, unread });
});

const markSchema = z.object({ action: z.literal("mark_all_read") });

export const PATCH = route(async (request: Request) => {
  const user = await requireApiUser();
  await parseBody(request, markSchema);
  await markAllNotificationsRead(user.id);
  return ok({ unread: 0 });
});
