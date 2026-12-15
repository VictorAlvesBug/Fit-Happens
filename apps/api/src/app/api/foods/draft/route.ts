import { requireUser } from "@/lib/auth";
import { handle, HttpError } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { draftFoodFromEntry } from "@/lib/myFoods";

export const dynamic = "force-dynamic";

/**
 * GET /api/foods/draft?entryId=
 * Rascunho de "Criar novo alimento a partir deste lançamento" (nada é gravado):
 * { draft: { name: "[dd/MM/aaaa] Nome", per100g, servings, ... }, existing }.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const entryId = new URL(req.url).searchParams.get("entryId");
  if (!entryId) throw new HttpError(400, "Informe o lançamento (entryId)");
  return Response.json(await draftFoodFromEntry(await getDb(), userId, entryId));
});
