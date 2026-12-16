import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { recipeFromDiary } from "@/lib/recipes";
import { recipeFromDiary as schema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * POST /api/recipes/from-diary { ids, name, servings, replace = true }
 * "Agrupar como receita": cria a receita com os itens e, com replace, troca os
 * itens por 1 lançamento da receita. Devolve { recipe, entry, removed }.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, schema);
  return Response.json(await recipeFromDiary(await getDb(), userId, input), { status: 201 });
});
