import { requireUser } from "@/lib/auth";
import { countFoods, hasFilters, lastUsedFor, myFoods, recentFoods, searchFoods, type FoodFilters } from "@/lib/foods";
import { handle, HttpError } from "@/lib/http";
import { readListOptions } from "@/lib/listing";
import { getDb } from "@/lib/mongodb";

export const dynamic = "force-dynamic";

/**
 * GET /api/foods/search?q=arroz&limit=30
 * Busca nos alimentos do usuário e do sistema (ignora acentos; "arro coz" acha
 * "Arroz, tipo 1, cozido"). Com q, devolve também `total` (quantos achou, até 1000).
 * Sem q, devolve os alimentos lançados recentemente e `lastUsed` (última quantidade de cada um).
 * Com mine=1, só os alimentos do próprio usuário (filtrados por q, se houver).
 * Filtros opcionais (juntos com q, ou sozinhos, sem q): owner=mine|system|community,
 * source=user|taco|tbca|off|mfp-import, createdFrom e createdTo (instantes ISO, inclusive) e
 * origin=mine,others,imported,taco,tbca,off,mfp-import (várias, separadas por vírgula; vale qualquer uma).
 */
const OWNERS = ["mine", "system", "community"] as const;
const SOURCES = ["user", "taco", "tbca", "off", "mfp-import"] as const;
const instant = (v: string | null, name: string) => {
  if (!v) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v) || Number.isNaN(Date.parse(v))) throw new HttpError(400, `${name} deve ser um instante ISO (ex.: 2026-12-01T03:00:00.000Z)`);
  return v;
};

function readFilters(url: URL): FoodFilters {
  const owner = url.searchParams.get("owner");
  const source = url.searchParams.get("source");
  if (owner && !OWNERS.includes(owner as (typeof OWNERS)[number])) throw new HttpError(400, "owner deve ser mine, system ou community");
  if (source && !SOURCES.includes(source as (typeof SOURCES)[number])) throw new HttpError(400, "source inválido");
  const createdFrom = instant(url.searchParams.get("createdFrom"), "createdFrom");
  const createdTo = instant(url.searchParams.get("createdTo"), "createdTo");
  const { origins } = readListOptions(url.searchParams);
  return {
    ...(origins.length ? { origins } : {}),
    ...(owner ? { owner: owner as FoodFilters["owner"] } : {}),
    ...(source ? { source: source as FoodFilters["source"] } : {}),
    ...(createdFrom ? { createdFrom } : {}),
    ...(createdTo ? { createdTo } : {}),
  };
}

export const GET = handle(async (req: Request) => {
  const userId = await requireUser(req);
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").slice(0, 100);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 30, 1), 50);
  const filters = readFilters(url);
  const db = await getDb();
  if (url.searchParams.get("mine") === "1") {
    const foods = await myFoods(db, userId, q, limit, filters);
    return Response.json({ foods, lastUsed: await lastUsedFor(db, userId, foods.map((f) => f._id)), mine: true });
  }
  if (!q.trim() && !hasFilters(filters)) {
    const { foods, lastUsed } = await recentFoods(db, userId, limit, (url.searchParams.get("meal") ?? "").slice(0, 40) || undefined);
    // Incluir como ingrediente de uma receita também conta como "última porção usada".
    return Response.json({ foods, lastUsed: { ...lastUsed, ...(await lastUsedFor(db, userId, foods.map((f) => f._id))) }, recent: true });
  }
  const [foods, total] = await Promise.all([searchFoods(db, userId, q, limit, filters), countFoods(db, userId, q, 1000, filters)]);
  return Response.json({ foods, total, lastUsed: await lastUsedFor(db, userId, foods.map((f) => f._id)), recent: false });
});
