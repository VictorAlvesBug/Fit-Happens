import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { createFood, listMyFoods } from "@/lib/myFoods";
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
  const input = await readJson(req, newFood);
  return Response.json({ food: await createFood(await getDb(), userId, input) }, { status: 201 });
});
