import { requireUser } from "@/lib/auth";
import { handle, HttpError } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { draftFromEntry } from "@/lib/recipes";

export const dynamic = "force-dynamic";

/**
 * GET /api/recipes/draft?entryId=
 * Rascunho de "Criar nova receita a partir deste lançamento" (nada é gravado):
 * { draft: { name: "[dd/MM/aaaa] Nome", ingredients, servings, cookedWeightG, description }, existing }.
 * `existing` é uma receita sua idêntica, se houver ("usar a existente").
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const entryId = new URL(req.url).searchParams.get("entryId");
  if (!entryId) throw new HttpError(400, "Informe o lançamento (entryId)");
  return Response.json(await draftFromEntry(await getDb(), userId, entryId));
});
