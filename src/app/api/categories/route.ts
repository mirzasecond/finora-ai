import { ok, parseBody, route } from "@/lib/api";
import { requireApiUser } from "@/lib/session";
import { createCategory, listCategories } from "@/lib/services/categories";
import { categoryInputSchema } from "@/lib/validation";

export const GET = route(async (request: Request) => {
  const user = await requireApiUser();
  const type = new URL(request.url).searchParams.get("type");
  const categories = await listCategories(user.id, type === "income" || type === "expense" ? type : undefined);
  return ok(categories);
});

export const POST = route(async (request: Request) => {
  const user = await requireApiUser();
  const input = await parseBody(request, categoryInputSchema);
  const category = await createCategory(user.id, input);
  return ok(category, { status: 201 });
});
