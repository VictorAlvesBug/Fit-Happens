import type { AnyBulkWriteOperation, Db } from "mongodb";
import { tacoCategory, type Food, type Nutrients } from "@fit-happens/shared";
import { collections } from "../mongodb.ts";

/** Formato de data/taco.json (gerado por scripts/taco/converter_taco.py). */
export interface TacoFile {
  fonte: string;
  alimentos: { sourceRef: string; name: string; category: string | null; per100g: Nutrients }[];
}

type SystemFood = Omit<Food, "createdAt" | "updatedAt">;

/** Converte a TACO para alimentos do sistema, com id determinístico "taco:<número>". */
export function tacoToFoods(file: TacoFile): SystemFood[] {
  return file.alimentos.map((a) => {
    const category = tacoCategory(a.category, a.name);
    return {
      _id: `taco:${a.sourceRef}`,
      ownerId: null,
      visibility: "system",
      source: "taco",
      sourceRef: a.sourceRef,
      name: a.name,
      servings: [{ name: "100 g", grams: 100 }],
      per100g: a.per100g,
      ...(category ? { quality: { category } } : {}),
      verified: true,
    };
  });
}

/** Importa/atualiza a TACO. Idempotente: rodar de novo só atualiza os mesmos documentos. */
export async function importTaco(db: Db, file: TacoFile): Promise<{ inserted: number; updated: number }> {
  const now = new Date().toISOString();
  const ops: AnyBulkWriteOperation<Food>[] = tacoToFoods(file).map(({ _id, ...fields }) => ({
    updateOne: {
      filter: { _id },
      update: { $set: { ...fields, updatedAt: now }, $setOnInsert: { createdAt: now } },
      upsert: true,
    },
  }));
  const result = await collections(db).foods.bulkWrite(ops, { ordered: false });
  return { inserted: result.upsertedCount, updated: result.modifiedCount };
}
