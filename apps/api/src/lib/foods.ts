import type { Db, Filter } from "mongodb";
import type { Food } from "@fit-happens/shared";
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

/** Regex de um termo que ignora acentos e casa no começo de uma palavra ("arro" acha "Arroz"). */
export function termRegex(term: string): RegExp {
  const body = [...normalize(term)]
    .map((ch) => (ACCENTS[ch] ? `[${ACCENTS[ch]}]` : ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${body}`, "iu");
}

/**
 * Ordena por relevância: alimentos do próprio usuário primeiro, depois os que
 * começam com o termo buscado, depois os nomes mais curtos.
 */
export function rankFoods<T extends Pick<Food, "name" | "ownerId">>(foods: T[], query: string, userId: string): T[] {
  const q = normalize(query.trim());
  const score = (f: T) => {
    const name = normalize(f.name);
    return (f.ownerId === userId ? 0 : 1000) + (name.startsWith(q) ? 0 : 100) + Math.min(name.length, 99);
  };
  return [...foods].sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name, "pt-BR"));
}

/** Busca por nome/marca: todos os termos precisam aparecer (no começo de alguma palavra). */
export async function searchFoods(db: Db, userId: string, query: string, limit = 30): Promise<Food[]> {
  const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (terms.length === 0) return [];
  const filter: Filter<Food> = {
    $and: [
      visibleTo(userId),
      ...terms.map((t) => {
        const re = termRegex(t);
        return { $or: [{ name: re }, { brand: re }] } as Filter<Food>;
      }),
    ],
  };
  const found = await collections(db).foods.find(filter).limit(300).toArray();
  return rankFoods(found, query, userId).slice(0, limit);
}

/** Alimentos lançados recentemente pelo usuário (sem repetir), do mais recente ao mais antigo. */
export async function recentFoods(db: Db, userId: string, limit = 20): Promise<Food[]> {
  const c = collections(db);
  const recent = await c.diaryEntries
    .aggregate<{ _id: string }>([
      { $match: { ownerId: userId, type: "food" } },
      { $sort: { createdAt: -1 } },
      { $limit: 300 },
      { $group: { _id: "$refId", last: { $first: "$createdAt" } } },
      { $sort: { last: -1 } },
      { $limit: limit },
    ])
    .toArray();
  const ids = recent.map((r) => r._id);
  const foods = await c.foods.find({ $and: [{ _id: { $in: ids } }, visibleTo(userId)] }).toArray();
  const byId = new Map(foods.map((f) => [f._id, f]));
  return ids.map((id) => byId.get(id)).filter((f): f is Food => !!f);
}

export async function getVisibleFood(db: Db, userId: string, foodId: string): Promise<Food | null> {
  return collections(db).foods.findOne({ $and: [{ _id: foodId }, visibleTo(userId)] });
}
