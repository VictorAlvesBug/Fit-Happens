import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import type { DiaryEntry, Food, Nutrients } from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";

/** Impressão digital dos valores por 100 g: o texto (nome, marca) não entra. */
export function nutrientsHash(per100g: Nutrients): string {
  const round = (n: unknown) => (typeof n === "number" ? Math.round(n * 1000) / 1000 : n);
  const rows = Object.entries(per100g)
    .filter(([, v]) => v != null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => [k, round(v)]);
  return createHash("sha1").update(JSON.stringify(rows)).digest("hex").slice(0, 16);
}

/**
 * Marca os lançamentos de alimentos do próprio usuário cujos valores mudaram depois do
 * lançamento ("outdated") ou cujo alimento foi excluído ("deleted"). Alimentos nativos e
 * da comunidade não mudam por aqui. Não grava nada: é calculado na leitura.
 */
export async function withFoodStatus(db: Db, userId: string, entries: DiaryEntry[]): Promise<DiaryEntry[]> {
  const ids = [...new Set(entries.filter((e) => e.type === "food").map((e) => e.refId))];
  if (!ids.length) return entries;
  // Alimentos já lançados: valores (só dos próprios, para o status) e origem/marca (para a linha "origem | marca").
  const found = await collections(db)
    .foods.find({ _id: { $in: ids } })
    .project<{ _id: string; per100g: Nutrients; ownerId: string | null; source: Food["source"]; brand?: string }>({ per100g: 1, ownerId: 1, source: 1, brand: 1 })
    .toArray();
  const byFood = new Map(found.map((f) => [f._id, f]));
  return entries.map((e) => {
    if (e.type !== "food") return e;
    const food = byFood.get(e.refId);
    const withOrigin: DiaryEntry = food
      ? { ...e, origin: { source: food.source, ownerId: food.ownerId, ...(food.brand ? { brand: food.brand } : {}) } }
      : e;
    if (!food || food.ownerId !== userId) {
      // Id próprio (sem prefixo "taco:"/"off:") que não existe mais.
      return !food && !e.refId.includes(":") ? { ...e, foodStatus: "deleted" } : withOrigin;
    }
    return nutrientsHash(e.snapshot.per100g) === nutrientsHash(food.per100g) ? withOrigin : { ...withOrigin, foodStatus: "outdated" };
  });
}

/** "Atualizar lançamento": troca os valores congelados pelos do alimento atual (a quantidade fica). */
export async function refreshEntryFood(db: Db, userId: string, entryId: string): Promise<DiaryEntry> {
  const c = collections(db).diaryEntries;
  const entry = await c.findOne({ _id: entryId, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  if (entry.type !== "food") throw new HttpError(400, "Só lançamentos de alimento podem ser atualizados");
  const food = await collections(db).foods.findOne({ _id: entry.refId, ownerId: userId });
  if (!food) throw new HttpError(404, "Alimento não encontrado");
  const snapshot = { name: food.brand ? `${food.name} (${food.brand})` : food.name, per100g: food.per100g };
  return (await c.findOneAndUpdate({ _id: entryId, ownerId: userId }, { $set: { snapshot } }, { returnDocument: "after" }))!;
}
