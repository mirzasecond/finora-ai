import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { exportUserData } from "@/lib/services/settings";
import { restoreBackup } from "@/lib/services/backup";
import { z } from "zod";

export const dynamic = "force-dynamic";

export const GET = route(async () => {
  const user = await requireApiUser();
  const data = await exportUserData(user.id);
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="finora-backup-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
});

const restoreSchema = z.object({ backup: z.unknown() });

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const body = await parseBody(request, restoreSchema);
  return ok(await restoreBackup(user.id, body.backup));
});
