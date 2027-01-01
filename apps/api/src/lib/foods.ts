import { type Origin } from "@/lib/listing";
import type { Db, Filter } from "mongodb";
import type { Food, FoodSource } from "@fit-happens/shared";
import { collections } from "./mongodb.ts";

/** Alimentos que o usuário pode ver: os do sistema, os dele e os públicos verificados. */
export function visibleTo(userId: string): Filter<Food> {
  return { $or: [{ ownerId: null }, { ownerId: userId }, { visibility: "public", verified: true }] };
}

const ACCENTS: Record<string, string> = {
  a: "aáàâãä",
  e: "eéèêë",
  i: "iíìîï",
  o: "oóòôõö",
  u: "uúùûü",
  c: "cç",
  n: "nñ",
};

export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

function termBody(term: string): string {
  return [...normalize(term)].map((ch) => (ACCENTS[ch] ? `[${ACCENTS[ch]}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("");
}

/** Regex de um termo que ignora acentos e casa em qualquer parte do nome ("rroz" acha "Arroz"). */
export function termRegex(term: string): RegExp {
  return new RegExp(termBody(term), "iu");
}

/**
 * Ordena por relevância: alimentos do próprio usuário primeiro, depois os que
 * começam com o termo buscado, depois os nomes mais curtos.
 */
export function rankFoods<T extends Pick<Food, "name" | "ownerId">>(foods: T[], query: string, userId: string): T[] {
  const q = normalize(query.trim());
  // Casar no começo de uma palavra vale mais do que casar no meio dela.
  const wordStart = new RegExp(`(^|[^\\p{L}\\p{N}])${termBody(q)}`, "u");
  const score = (f: T) => {
    const name = normalize(f.name);
    return (f.ownerId === userId ? 0 : 1000) + (name.startsWith(q) ? 0 : wordStart.test(name) ? 50 : 100) + Math.min(name.length, 49);
  };
  return [...foods].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name, "pt-BR"));
}

/** Filtros opcionais da busca (além do nome). */
export interface FoodFilters {
  /** mine = do usuário; system = TACO, TBCA e produtos em cache (sem dono); community = de outros usuários. */
  owner?: "mine" | "system" | "community";
  source?: FoodSource;
  /** Origens marcadas (vale qualquer uma): mine = criado por ele, others = criado por outro usuário, ou a fonte (taco, tbca, off, mfp-import). */
  origins?: Origin[];
  /** Criado entre estes instantes (ISO), inclusive. */
  createdFrom?: string;
  createdTo?: string;
}

export const hasFilters = (f: FoodFilters) => !!(f.owner || f.source || f.origins?.length || f.createdFrom || f.createdTo);

/** Junta `base` com os filtros do usuário. */
function withFilters(base: Filter<Food>, userId: string, f: FoodFilters): Filter<Food> {
  const parts: Filter<Food>[] = [base];
  if (f.owner === "mine") parts.push({ ownerId: userId });
  else if (f.owner === "system") parts.push({ ownerId: null });
  else if (f.owner === "community") parts.push({ ownerId: { $nin: [null, userId] } });
  if (f.source) parts.push({ source: f.source });
  if (f.origins?.length) {
    parts.push({
      $or: f.origins.map((o) =>
        o === "mine"
          ? { source: "user", ownerId: userId, imported: { $ne: true } }
          : o === "others"
            ? { source: "user", ownerId: { $nin: [null, userId] }, imported: { $ne: true } }
            : o === "imported"
              ? { $or: [{ source: "mfp-import" }, { imported: true }] }
              : { source: o },
      ) as Filter<Food>[],
    });
  }
  if (f.createdFrom || f.createdTo) {
    parts.push({ createdAt: { ...(f.createdFrom ? { $gte: f.createdFrom } : {}), ...(f.createdTo ? { $lte: f.createdTo } : {}) } });
  }
  return parts.length === 1 ? base : { $and: parts };
}

/** Filtro de busca: todos os termos precisam aparecer (no começo de alguma palavra do nome ou da marca). */
function searchFilter(base: Filter<Food>, query: string): Filter<Food> | null {
  const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (terms.length === 0) return null;
  return {
    $and: [
      base,
      ...terms.map((t) => {
        const re = termRegex(t);
        return { $or: [{ name: re }, { brand: re }] } as Filter<Food>;
      }),
    ],
  };
}

/** Fora das listas e da busca: ingredientes criados ao copiar receita de outra pessoa. */
const listed = (f: Filter<Food>): Filter<Food> => ({ $and: [f, { hidden: { $ne: true } }] });

/** Busca por nome/marca nos alimentos visíveis ao usuário. */
export async function searchFoods(db: Db, userId: string, query: string, limit = 30, filters: FoodFilters = {}): Promise<Food[]> {
  const base = listed(withFilters(visibleTo(userId), userId, filters));
  const filter = searchFilter(base, query) ?? (hasFilters(filters) ? base : null);
  if (!filter) return [];
  const found = await collections(db).foods.find(filter).limit(300).toArray();
  // Sem nome, só filtros: os mais novos primeiro.
  if (!query.trim()) return found.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  return rankFoods(found, query, userId).slice(0, limit);
}

/** Quantos alimentos a busca acharia (até `cap`), para sugerir buscas com menos palavras. */
export async function countFoods(db: Db, userId: string, query: string, cap = 1000, filters: FoodFilters = {}): Promise<number> {
  const base = listed(withFilters(visibleTo(userId), userId, filters));
  const filter = searchFilter(base, query) ?? (hasFilters(filters) ? base : null);
  if (!filter) return 0;
  return collections(db).foods.countDocuments(filter, { limit: cap });
}

/** Alimentos do próprio usuário (aba "Meus Alimentos"), filtrados por `query` se houver. */
export async function myFoods(db: Db, userId: string, query: string, limit = 50, filters: FoodFilters = {}): Promise<Food[]> {
  const mine: Filter<Food> = listed(withFilters({ ownerId: userId }, userId, { ...filters, owner: undefined }));
  const filter = searchFilter(mine, query) ?? mine;
  const found = await collections(db).foods.find(filter).limit(500).toArray();
  return query.trim()
    ? rankFoods(found, query, userId).slice(0, limit)
    : found.sort((a, b) => a.name.localeCompare(b.name, "pt-BR")).slice(0, limit);
}

/** Última quantidade usada de um alimento (para a quantidade abrir já preenchida). */
export interface LastUsed {
  grams: number;
  serving?: { name: string; quantity: number };
}

/**
 * Alimentos lançados recentemente pelo usuário (sem repetir), do mais recente ao
 * mais antigo, com a última quantidade lançada de cada um. Com `mealSlotId`, vêm primeiro os
 * que ele costuma lançar naquela refeição; o que faltar para `limit` completa com os recentes gerais.
 */
export async function recentFoods(
  db: Db,
  userId: string,
  limit = 20,
  mealSlotId?: string,
): Promise<{ foods: Food[]; lastUsed: Record<string, LastUsed> }> {
  const c = collections(db);
  type Recent = { _id: string; grams: number; serving?: LastUsed["serving"] | null };
  const query = (extra: Record<string, unknown>) =>
    c.diaryEntries
      .aggregate<Recent>([
        { $match: { ownerId: userId, type: "food", ...extra } },
        { $sort: { createdAt: -1 } },
        { $limit: 300 },
        { $group: { _id: "$refId", last: { $first: "$createdAt" }, grams: { $first: "$grams" }, serving: { $first: "$serving" } } },
        { $sort: { last: -1 } },
        { $limit: limit },
      ])
      .toArray();
  let recent = mealSlotId ? await query({ mealSlotId }) : [];
  if (recent.length < limit) {
    const seen = new Set(recent.map((r) => r._id));
    recent = [...recent, ...(await query({})).filter((r) => !seen.has(r._id))].slice(0, limit);
  }
  const ids = recent.map((r) => r._id);
  const foods = await c.foods.find({ $and: [{ _id: { $in: ids } }, visibleTo(userId)] }).toArray();
  const byId = new Map(foods.map((f) => [f._id, f]));
  const lastUsed: Record<string, LastUsed> = {};
  for (const r of recent) lastUsed[r._id] = { grams: r.grams, ...(r.serving ? { serving: r.serving } : {}) };
  return { foods: ids.map((id) => byId.get(id)).filter((f): f is Food => !!f), lastUsed };
}

/**
 * Última quantidade usada de cada item, lançada no Diário ou incluída como ingrediente de uma
 * receita sua (vale a mais recente). Itens nunca usados ficam de fora.
 */
export async function lastUsedFor(db: Db, userId: string, ids: string[]): Promise<Record<string, LastUsed>> {
  if (ids.length === 0) return {};
  const c = collections(db);
  const best = new Map<string, { at: string; used: LastUsed }>();
  const take = (id: string, at: string, grams: number, serving?: LastUsed["serving"] | null) => {
    const cur = best.get(id);
    if (!cur || at > cur.at) best.set(id, { at, used: { grams, ...(serving ? { serving } : {}) } });
  };
  const entries = await c.diaryEntries
    .aggregate<{ _id: string; at: string; grams: number; serving?: LastUsed["serving"] | null }>([
      { $match: { ownerId: userId, refId: { $in: ids }, type: { $in: ["food", "recipe"] } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$refId", at: { $first: "$createdAt" }, grams: { $first: "$grams" }, serving: { $first: "$serving" } } },
    ])
    .toArray();
  for (const e of entries) take(e._id, e.at, e.grams, e.serving);
  const want = new Set(ids);
  const recipes = await c.recipes
    .find({ ownerId: userId, "ingredients.refId": { $in: ids } }, { projection: { ingredients: 1, updatedAt: 1 } })
    .sort({ updatedAt: -1 })
    .limit(200)
    .toArray();
  for (const r of recipes) {
    for (const i of r.ingredients) if (want.has(i.refId) && i.grams > 0) take(i.refId, r.updatedAt, i.grams, i.serving);
  }
  return Object.fromEntries([...best].map(([id, v]) => [id, v.used]));
}

export async function getVisibleFood(db: Db, userId: string, foodId: string): Promise<Food | null> {
  return collections(db).foods.findOne({ $and: [{ _id: foodId }, visibleTo(userId)] });
}
