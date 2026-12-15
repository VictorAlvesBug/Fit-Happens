import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { applyEntryToRecipe } from "@/lib/recipes";
import { applyEntry } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/recipes/:id/apply-entry { entryId }
 * "Atualizar a receita com este lançamento": a receita passa a ter a composição do lançamento,
 * que fica sincronizado. Outros lançamentos da receita ficam desatualizados (o app pergunta
 * quais atualizar). Devolve { recipe, entry }.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const { entryId } = await readJson(req, applyEntry);
  return Response.json(await applyEntryToRecipe(await getDb(), userId, id, entryId));
});
