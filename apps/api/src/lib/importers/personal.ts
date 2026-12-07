import type { AnyBulkWriteOperation, Db } from "mongodb";
import type { Food, Nutrients } from "@fit-happens/shared";
import { collections } from "../mongodb.ts";

/** Formato de data/alimentos-pessoais.json (chaves em português). */
export interface PersonalFoodsFile {
  alimentos: {
    nome: string;
    origem?: string;
    privado?: boolean;
    porcoes: { nome: string; gramas: number }[];
    por100g: Record<string, number | null>;
  }[];
}

const OPTIONAL_MAP: Record<string, keyof Nutrients> = {
  sodioMg: "sodiumMg",
  potassioMg: "potassiumMg",
  calcioMg: "calciumMg",
  ferroMg: "ironMg",
  colesterolMg: "cholesterolMg",
  gordurasSaturadas: "saturatedFat",
  gordurasTrans: "transFat",
};
const REQUIRED = ["kcal", "carboidratosTotais", "gorduras", "proteinas"] as const;

function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function mapPersonalNutrients(p: Record<string, number | null>, name: string): Nutrients {
  for (const key of REQUIRED) {
    if (typeof p[key] !== "number") throw new Error(`"${name}" sem ${key}`);
  }
  const n: Nutrients = {
    kcal: p.kcal!,
    carbsTotal: p.carboidratosTotais!,
    fiber: p.fibras ?? null,
    fat: p.gorduras!,
    protein: p.proteinas!,
  };
  for (const [pt, en] of Object.entries(OPTIONAL_MAP)) {
    if (pt in p) (n as unknown as Record<string, number | null>)[en] = p[pt] ?? null;
  }
  const unknown = Object.keys(p).filter((k) => k !== "fibras" && !REQUIRED.includes(k as never) && !(k in OPTIONAL_MAP));
  if (unknown.length) throw new Error(`"${name}" com campos desconhecidos: ${unknown.join(", ")}`);
  return n;
}

/** Converte para alimentos privados do usuário, com id determinístico por nome. */
export function personalToFoods(file: PersonalFoodsFile, ownerId: string) {
  return file.alimentos.map((a) => ({
    _id: `mfp:${ownerId}:${slug(a.nome)}`,
    ownerId,
    visibility: a.privado === false ? ("public" as const) : ("private" as const),
    source: "mfp-import" as const,
    name: a.nome,
    servings: a.porcoes.map((s) => ({ name: s.nome, grams: s.gramas })),
    per100g: mapPersonalNutrients(a.por100g, a.nome),
    verified: false,
  }));
}

/** Importa os alimentos pessoais para o usuário. Idempotente. */
export async function importPersonalFoods(
  db: Db,
  file: PersonalFoodsFile,
  ownerId: string,
): Promise<{ inserted: number; updated: number }> {
  const now = new Date().toISOString();
  const foods = personalToFoods(file, ownerId);
  const ids = new Set(foods.map((f) => f._id));
  if (ids.size !== foods.length) throw new Error("Há alimentos com nomes repetidos no arquivo");
  const ops: AnyBulkWriteOperation<Food>[] = foods.map(({ _id, ...fields }) => ({
    updateOne: {
      filter: { _id },
      update: { $set: { ...fields, updatedAt: now }, $setOnInsert: { createdAt: now } },
      upsert: true,
    },
  }));
  const result = await collections(db).foods.bulkWrite(ops, { ordered: false });
  return { inserted: result.upsertedCount, updated: result.modifiedCount };
}
