import { requireUser } from "@/lib/auth";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { refreshEntryRecipe } from "@/lib/recipes";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * POST /api/diary/:id/refresh-recipe
 * "Atualizar lançamento": troca a composição pela da receita atual, mantendo os gramas.
 */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  return Response.json({ entry: await refreshEntryRecipe(await getDb(), userId, id) });
});
