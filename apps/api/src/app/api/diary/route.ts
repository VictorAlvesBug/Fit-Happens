import { requireUser } from "@/lib/auth";
import { createEntry, getNote, listEntries } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { withRecipeStatus } from "@/lib/recipes";
import { isoDate, newEntry } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** GET /api/diary?date=2026-12-10: lançamentos e nota do dia (receitas com recipeStatus quando desatualizadas). */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const date = isoDate.parse(new URL(req.url).searchParams.get("date"));
  const db = await getDb();
  const [entries, note] = await Promise.all([listEntries(db, userId, date), getNote(db, userId, date)]);
  return Response.json({ entries: await withRecipeStatus(db, userId, entries), note: note?.text ?? "" });
});

/** POST /api/diary { date, mealSlotId, type = "food" | "recipe", refId, grams, serving?, ingredients? }: lança um alimento ou receita. */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, newEntry);
  const db = await getDb();
  // Com o status (Personalizado) já na resposta: o lançamento recém-feito abre com a mesma etiqueta do Diário.
  const [entry] = await withRecipeStatus(db, userId, [await createEntry(db, userId, input)]);
  return Response.json({ entry }, { status: 201 });
});
