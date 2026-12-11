import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { mealsUpdate } from "@/lib/schemas";
import { mealEntryCounts, updateMeals } from "@/lib/settings";

export const dynamic = "force-dynamic";

/** GET /api/me/meals → { counts }: quantos lançamentos cada refeição tem (todos os dias). */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  return Response.json({ counts: await mealEntryCounts(await getDb(), userId) });
});

/**
 * PUT /api/me/meals { mealSlots, moveEntries } → { user, moved }
 * Grava as refeições (nome, ordem, metas). Os lançamentos de uma refeição
 * removida vão para `moveEntries[id]`; sem destino, responde 409.
 */
export const PUT = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, mealsUpdate);
  return Response.json(await updateMeals(await getDb(), userId, input));
});
