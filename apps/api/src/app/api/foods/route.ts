import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { createFood, listMyFoods, relinkEntryToFood } from "@/lib/myFoods";
import { newFood } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/** GET /api/foods?q=: alimentos do próprio usuário ("Meus Alimentos"), em ordem alfabética. */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 100);
  return Response.json({ foods: await listMyFoods(await getDb(), userId, q) });
});

/**
 * POST /api/foods { name, brand?, barcode?, per100g, referenceGrams?, servings, defaultServing?, quality?, copiedFrom? }
 * Cadastra um alimento próprio (privado). Os valores vão sempre por 100 g.
 */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { linkEntryId, ...input } = await readJson(req, newFood);
  const db = await getDb();
  const food = await createFood(db, userId, input);
  // "Criar novo alimento a partir deste lançamento": o lançamento passa a apontar para o novo.
  const entry = linkEntryId ? await relinkEntryToFood(db, userId, linkEntryId, food._id) : undefined;
  return Response.json({ food, ...(entry ? { entry } : {}) }, { status: 201 });
});
