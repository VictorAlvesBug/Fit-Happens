import { requireUser } from "@/lib/auth";
import { copyMeals } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { copyMeals as copyMealsSchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** POST /api/diary/copy-meals { from, to, mealSlotIds }: copia refeições inteiras de um dia para outro. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, copyMealsSchema);
  return Response.json({ entries: await copyMeals(await getDb(), userId, input) }, { status: 201 });
});
