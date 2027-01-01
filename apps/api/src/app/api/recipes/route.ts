import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { createRecipe, listRecipes, relinkEntryToRecipe } from "@/lib/recipes";
import { byFavorite, favoriteIds, inDateRanges, readListOptions, sortListed } from "@/lib/listing";
import { pageOf, readPage } from "@/lib/paging";
import { newRecipe } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * GET /api/recipes?q=&uses=&createdFrom=&createdTo=: receitas do usuário (todos os termos no nome da receita ou
 * de um ingrediente, sem acento); `uses` (id de alimento ou receita) só as que o têm como ingrediente; criadas entre os dois instantes ISO (inclusive; ambos opcionais).
 * Cada uma vem calculada: { _id, name, servings, servingGrams, per100g, totalWeightG,
 * totalRawG, ingredients[{ type, refId, grams, name, per100g }], quality, ... }.
 * Com `limit` (1 a 200) vem uma página e `nextCursor` (null na última); sem `limit`, a lista inteira. `total` é o tamanho da lista já filtrada.
 * Ordem e filtros valem para a lista toda, antes de fatiar: `sort` (name | created | updated), `order` (asc | desc),
 * `origin` (mine = criada por ele, others = por outro usuário; as demais origens só existem em alimentos e não acham receita),
 * `updatedFrom`/`updatedTo`. Padrão: alfabética A→Z.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const params = new URL(req.url).searchParams;
  const q = (params.get("q") ?? "").slice(0, 100);
  const opts = readListOptions(params);
  const uses = params.get("uses")?.slice(0, 100) || undefined;
  const recipes = await listRecipes(await getDb(), userId, q, uses);
  const favs = opts.favorite ? await favoriteIds(await getDb(), userId) : new Set<string>();
  const list = sortListed(
    byFavorite(recipes, opts, favs).filter((r) => inDateRanges(r, opts) && (!opts.origins.length || opts.origins.some((o) => (o === "mine" ? r.ownerId === userId : o === "others" ? r.ownerId !== userId : false)))),
    opts,
  );
  const page = readPage(params);
  if (!page) return Response.json({ recipes: list });
  const { items, nextCursor } = pageOf(list, page);
  return Response.json({ recipes: items, nextCursor, total: list.length });
});

/** POST /api/recipes { name, description?, ingredients[{ type, refId, grams, serving? }], servings, cookedWeightG?, copiedFrom?, linkEntryId? } */
export const POST = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const { linkEntryId, ...input } = await readJson(req, newRecipe);
  const db = await getDb();
  const recipe = await createRecipe(db, userId, input);
  // Receita criada a partir de um lançamento: o lançamento passa a apontar para ela.
  const entry = linkEntryId ? await relinkEntryToRecipe(db, userId, linkEntryId, recipe._id) : undefined;
  return Response.json({ recipe, ...(entry ? { entry } : {}) }, { status: 201 });
});
