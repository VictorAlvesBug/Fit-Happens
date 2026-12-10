import { requireUser } from "@/lib/auth";
import { copyEntries } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { copyEntries as copySchema } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** POST /api/diary/copy { ids, date, mealSlotId }: copia lançamentos para outro dia/refeição. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { ids, date, mealSlotId } = await readJson(req, copySchema);
  const entries = await copyEntries(await getDb(), userId, ids, { date, mealSlotId });
  return Response.json({ entries }, { status: 201 });
});
