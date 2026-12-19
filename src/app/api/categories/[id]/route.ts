import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { deleteCategory, updateCategory } from "@/lib/services/categories";
import { categoryInputSchema } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export const PATCH = route(async (request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  const input = await parseBody(request, categoryInputSchema.partial());
  return ok(await updateCategory(user.id, id, input));
});

export const DELETE = route(async (_request: Request, context: Context) => {
  const user = await requireApiUser();
  const { id } = await context.params;
  await deleteCategory(user.id, id);
  return ok({ deleted: true });
});
