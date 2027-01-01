import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { copyPublicRecipe } from "@/lib/copyRecipe";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/recipes/public/:id/copy: cria uma receita sua a partir de uma publicada (independente da original). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ recipe: await copyPublicRecipe(await getDb(), userId, id) }, { status: 201 });
});
