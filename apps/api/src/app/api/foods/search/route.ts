import { requireUser } from "@/lib/auth";
import { countFoods, myFoods, recentFoods, searchFoods } from "@/lib/foods";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/**
 * GET /api/foods/search?q=arroz&limit=30
 * Busca nos alimentos do usuário e do sistema (ignora acentos; "arro coz" acha
 * "Arroz, tipo 1, cozido"). Com q, devolve também `total` (quantos achou, até 1000).
 * Sem q, devolve os alimentos lançados recentemente e `lastUsed` (última quantidade de cada um).
 * Com mine=1, só os alimentos do próprio usuário (filtrados por q, se houver).
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 100);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 30, 1), 50);
  const db = await getDb();
  if (url.searchParams.get("mine") === "1") {
    return Response.json({ foods: await myFoods(db, userId, q, limit), mine: true });
  }
  if (!q.trim()) {
    const { foods, lastUsed } = await recentFoods(db, userId, limit);
    return Response.json({ foods, lastUsed, recent: true });
  }
  const [foods, total] = await Promise.all([searchFoods(db, userId, q, limit), countFoods(db, userId, q)]);
  return Response.json({ foods, total, recent: false });
});
