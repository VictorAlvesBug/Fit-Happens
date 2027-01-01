import { requireUser } from "@/lib/auth";
import { handle, readJson } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { createFood, listMyFoods, relinkEntryToFood } from "@/lib/myFoods";
import { byFavorite, favoriteIds, inDateRanges, isImportedFood, readListOptions, sortListed } from "@/lib/listing";
import { pageOf, readPage } from "@/lib/paging";
import { newFood } from "@/lib/schemas";

export const dynamic = "force-dynamic";

/**
 * GET /api/foods?q=&limit=&cursor=: alimentos do próprio usuário ("Meus Alimentos"), em ordem alfabética.
 * Com `limit` (1 a 200) vem uma página e `nextCursor` (null na última); passe o `nextCursor` como `cursor` para a seguinte.
 * `total` é o tamanho da lista inteira já filtrada (para o contador da aba). Sem `limit` vem a lista inteira, como antes.
 * Ordem e filtros valem para a lista toda, antes de fatiar: `sort` (name | created | updated) e `order` (asc | desc),
 * `origin` (várias, separadas por vírgula: mine, others, taco, tbca, off, mfp-import),
 * `createdFrom`/`createdTo` e `updatedFrom`/`updatedTo` (instantes ISO). Padrão: alfabética A→Z, sem filtros.
 * Aqui só há alimentos do próprio usuário: `mine` = os criados por ele (não inclui importados); `imported` = importados; `others` e as fontes nativas (TACO etc.) não acham nada.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 100);
  const opts = readListOptions(new URL(req.url).searchParams);
  const all = await listMyFoods(await getDb(), userId, q);
  const favs = opts.favorite ? await favoriteIds(await getDb(), userId) : new Set<string>();
  const foods = sortListed(
    byFavorite(all, opts, favs).filter((f) => inDateRanges(f, opts) && (!opts.origins.length || opts.origins.some((o) => (o === "mine" ? f.source === "user" && !f.imported : o === "others" ? false : o === "imported" ? isImportedFood(f) : f.source === o)))),
    opts,
  );
  const page = readPage(new URL(req.url).searchParams);
  if (!page) return Response.json({ foods });
  const { items, nextCursor } = pageOf(foods, page);
  return Response.json({ foods: items, nextCursor, total: foods.length });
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
