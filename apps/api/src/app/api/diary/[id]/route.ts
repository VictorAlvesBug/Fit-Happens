import { requireUser } from "@/lib/auth";
import { deleteEntry, updateEntry } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { withRecipeStatus } from "@/lib/recipes";
import { entryPatch } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/diary/:id { grams?, serving?, date?, mealSlotId? }: edita a quantidade e/ou move. */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const patch = await readJson(req, entryPatch);
  const db = await getDb();
  const [entry] = await withRecipeStatus(db, userId, [await updateEntry(db, userId, id, patch)]);
  return Response.json({ entry });
});

/** DELETE /api/diary/:id */
export const DELETE = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  await deleteEntry(await getDb(), userId, id);
  return new Response(null, { status: 204 });
});
