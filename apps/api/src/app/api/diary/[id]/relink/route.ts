import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { relinkEntryToRecipe } from "@/lib/recipes";
import { relinkEntry } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/diary/:id/relink { recipeId }: liga o lançamento a outra receita sua (ex.: "usar a existente"). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const { recipeId } = await readJson(req, relinkEntry);
  return Response.json({ entry: await relinkEntryToRecipe(await getDb(), userId, id, recipeId) });
});
