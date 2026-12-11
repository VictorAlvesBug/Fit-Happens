import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { createRecipe, listRecipes } from "@/lib/recipes";
import { newRecipe } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * GET /api/recipes?q=: receitas do usuário (todos os termos no nome, sem acento).
 * Cada uma vem calculada: { _id, name, servings, servingGrams, per100g, totalWeightG,
 * totalRawG, ingredients[{ type, refId, grams, name, per100g }], quality, ... }.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 100);
  return Response.json({ recipes: await listRecipes(await getDb(), userId, q) });
});

/** POST /api/recipes { name, description?, ingredients[{ type, refId, grams, serving? }], servings, cookedWeightG?, copiedFrom? } */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const input = await readJson(req, newRecipe);
  return Response.json({ recipe: await createRecipe(await getDb(), userId, input) }, { status: 201 });
});
