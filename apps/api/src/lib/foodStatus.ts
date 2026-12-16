import { createHash } from "node:crypto";
import type { Db } from "mongodb";
import type { DiaryEntry, Nutrients } from "@fit-happens/shared";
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
  const mine = await collections(db)
    .foods.find({ _id: { $in: ids }, ownerId: userId })
    .project<{ _id: string; per100g: Nutrients }>({ per100g: 1 })
    .toArray();
  const byId = new Map(mine.map((f) => [f._id, nutrientsHash(f.per100g)]));
  return entries.map((e) => {
    if (e.type !== "food") return e;
    const current = byId.get(e.refId);
    if (current === undefined) {
      // Id próprio (sem prefixo "taco:"/"off:") que não existe mais.
      return e.refId.includes(":") ? e : { ...e, foodStatus: "deleted" };
    }
    return nutrientsHash(e.snapshot.per100g) === current ? e : { ...e, foodStatus: "outdated" };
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
