import { route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { readReceiptFile } from "@/lib/services/receipts";

type Context = { params: Promise<{ id: string }> };

/**
 * Authenticated, non-public receipt access. Files are never exposed through
 * public object URLs — ownership is verified on every request.
 */
export const GET = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  const file = await readReceiptFile(user.id, id);

  return new Response(new Uint8Array(file.buffer), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(file.fileName)}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});

export const dynamic = "force-dynamic";
