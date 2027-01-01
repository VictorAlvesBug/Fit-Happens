import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { getPublicRecipe } from "@/lib/publicRecipes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/recipes/public/:id: receita publicada de outra pessoa, só leitura, com o autor. */
export const GET = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json(await getPublicRecipe(await getDb(), userId, id));
});
