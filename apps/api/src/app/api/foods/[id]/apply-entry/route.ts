import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { applyEntryToFood } from "@/lib/myFoods";
import { applyEntry } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** POST /api/foods/:id/apply-entry { entryId }: leva os valores do lançamento para o alimento. */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const { entryId } = await readJson(req, applyEntry);
  return Response.json({ food: await applyEntryToFood(await getDb(), userId, id, entryId) });
});
