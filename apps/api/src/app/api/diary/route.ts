import { requireUser } from "@/lib/auth";
import { createEntry, listEntries } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { isoDate, newEntry } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** GET /api/diary?date=2026-12-10: lançamentos do dia. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const date = isoDate.parse(new URL(req.url).searchParams.get("date"));
  return Response.json({ entries: await listEntries(await getDb(), userId, date) });
});

/** POST /api/diary { date, mealSlotId, refId, grams, serving? }: lança um alimento. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, newEntry);
  const entry = await createEntry(await getDb(), userId, input);
  return Response.json({ entry }, { status: 201 });
});
