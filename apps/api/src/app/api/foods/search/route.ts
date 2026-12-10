import { requireUser } from "@/lib/auth";
import { recentFoods, searchFoods } from "@/lib/foods";
import { handle } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/**
 * GET /api/foods/search?q=arroz&limit=30
 * Busca nos alimentos do usuário e do sistema (ignora acentos; "arro coz" acha
 * "Arroz, tipo 1, cozido"). Sem q, devolve os alimentos lançados recentemente.
 */
export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 100);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 30, 1), 50);
  const db = await getDb();
  const foods = q.trim() ? await searchFoods(db, userId, q, limit) : await recentFoods(db, userId, limit);
  return Response.json({ foods, recent: !q.trim() });
});
