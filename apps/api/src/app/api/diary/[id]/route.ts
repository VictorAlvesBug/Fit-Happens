import { requireUser } from "@/lib/auth";
import { parseChangeHints, resolveFieldChange } from "@/lib/conflict";
import { deleteEntry, updateEntry } from "@/lib/diary";
import { handle, readJson } from "@/lib/http";
import { collections, getDb } from "@/lib/mongodb";
import { withRecipeStatus } from "@/lib/recipes";
import { entryPatch } from "@/lib/schemas";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const TRACKED = ["grams", "serving", "date", "mealSlotId"] as const;

/**
 * PATCH /api/diary/:id { grams?, serving?, date?, mealSlotId? }: edita a quantidade e/ou move.
 * Com os cabeçalhos opcionais `X-Changed-At` e `X-Base` (alteração feita sem conexão e enviada
 * depois), confere se outro aparelho mudou o mesmo campo: vale a alteração mais recente e a
 * resposta traz `conflict` { winner, theirsAt, fields: [{ key, mine, theirs }] }.
 */
export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const userId = await requireUser(req);
  const { id } = await params;
  const patch = await readJson(req, entryPatch);
  const db = await getDb();
  const hints = parseChangeHints(req);
  const current = hints && Object.keys(patch).some((k) => (TRACKED as readonly string[]).includes(k)) ? await collections(db).diaryEntries.findOne({ _id: id, ownerId: userId }) : null;
  if (hints && current) {
    const r = resolveFieldChange(patch, hints, current as unknown as Record<string, unknown>, current.updatedAt, TRACKED);
    if (r.conflicts.length) {
      const conflict = { winner: r.winner, theirsAt: current.updatedAt ?? null, fields: r.conflicts };
      const saved = Object.keys(r.apply).length ? await updateEntry(db, userId, id, r.apply as typeof patch) : current;
      const [entry] = await withRecipeStatus(db, userId, [saved]);
      return Response.json({ entry, conflict });
    }
  }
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
