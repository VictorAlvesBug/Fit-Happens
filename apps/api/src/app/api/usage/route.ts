import { requireUser } from "@/lib/auth";
import { handle, HttpError } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { itemUsage } from "@/lib/recipes";

export const dynamic = "force-dynamic";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/usage?type=food|recipe&id=&dir=past|future&from=YYYY-MM-DD&limit=20&onlyOutdated=1
 * "Onde foi usado": lançamentos do alimento ou da receita (direto ou dentro de uma receita
 * lançada), de `from` para trás ("past", inclusive) ou para a frente ("future", depois de
 * `from`). Devolve { rows: [{ _id, date, mealSlotId, grams, name, viaRecipe?, status?, customized? }], more }.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const p = new URL(req.url).searchParams;
  const type = p.get("type");
  const id = p.get("id");
  const dir = p.get("dir") === "future" ? "future" : "past";
  const from = p.get("from") ?? "";
  if ((type !== "food" && type !== "recipe") || !id) throw new HttpError(400, "Informe type (food ou recipe) e id");
  if (!DATE.test(from)) throw new HttpError(400, "from deve ser uma data YYYY-MM-DD");
  const limit = Math.min(50, Math.max(1, Number(p.get("limit") ?? 20) || 20));
  const onlyOutdated = p.get("onlyOutdated") === "1";
  return Response.json(await itemUsage(await getDb(), userId, { type, id, dir, from, limit, onlyOutdated }));
});
