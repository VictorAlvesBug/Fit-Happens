import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { reportRecipe } from "@/lib/reports";
import { recipeReport } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/recipes/public/:id/report { reason, note? }: denuncia uma receita publicada (uma vez por pessoa). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const body = await readJson(req, recipeReport);
  return Response.json(await reportRecipe(await getDb(), userId, id, body), { status: 201 });
});
