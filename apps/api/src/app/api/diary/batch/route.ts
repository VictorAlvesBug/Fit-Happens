import { requireUser } from "@/lib/auth";
import { deleteEntries, moveEntries } from "@/lib/diary";
import { withRecipeStatus } from "@/lib/recipes";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { batchAction } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * POST /api/diary/batch
 * { action: "move", ids, date, mealSlotId, beforeId? } → { entries } (já movidos)
 * { action: "delete", ids } → { entries } (removidos; use /restore para desfazer)
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, batchAction);
  const db = await getDb();
  const entries =
    input.action === "move"
      ? await withRecipeStatus(db, userId, await moveEntries(db, userId, input.ids, { date: input.date, mealSlotId: input.mealSlotId }, input.beforeId))
      : await deleteEntries(db, userId, input.ids);
  return Response.json({ entries });
});
