import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { recipeFromEntry } from "@/lib/recipes";
import { recipeFromEntry as schema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * POST /api/recipes/from-entry { entryId, name }
 * "Salvar versão lançada": cria uma receita com a composição do lançamento e liga
 * o lançamento a ela. Devolve { recipe, entry }.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, schema);
  return Response.json(await recipeFromEntry(await getDb(), userId, input), { status: 201 });
});
