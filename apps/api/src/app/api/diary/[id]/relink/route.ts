import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { relinkEntryToFood } from "@/lib/myFoods";
import { relinkEntryToRecipe } from "@/lib/recipes";
import { relinkEntry } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/diary/:id/relink { recipeId } ou { foodId }: liga o lançamento a outra receita/alimento seu ("usar o existente"). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const body = await readJson(req, relinkEntry);
  const db = await getDb();
  const entry = "foodId" in body ? await relinkEntryToFood(db, userId, id, body.foodId) : await relinkEntryToRecipe(db, userId, id, body.recipeId);
  return Response.json({ entry });
});
