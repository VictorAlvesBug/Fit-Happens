import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import type { Food, Nutrients, RecipeIngredient, ResolvedRecipe } from "@fit-happens/shared";
import { visibleTo } from "./foods.ts";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { freeName } from "./names.ts";
import { visibleAuthor } from "./publicRecipes.ts";
import { createRecipe, getRecipe } from "./recipes.ts";

/** Os valores que definem "o mesmo alimento" ao reaproveitar: arredondados para ignorar ruído de gravação. */
const KEYS = ["kcal", "carbsTotal", "fat", "protein"] as const;
const sameValues = (a: Nutrients, b: Nutrients) => KEYS.every((k) => Math.abs((a[k] ?? 0) - (b[k] ?? 0)) < 0.05);

interface Source {
  name: string;
  brand?: string;
  per100g: Nutrients;
  servings: Food["servings"];
  defaultServing?: string;
  referenceGrams?: number;
  quality?: Food["quality"];
}

/**
 * Alimento da pessoa equivalente ao do autor (mesmo nome, marca e valores): reaproveita o que ela já tem,
 * inclusive ingredientes criados em cópias anteriores. Se não existe, cria um alimento escondido (só vale
 * como ingrediente: não aparece em Meus Alimentos nem na busca), independente do original.
 */
async function ensureFood(db: Db, userId: string, src: Source): Promise<string> {
  const c = collections(db).foods;
  const brand = src.brand?.trim() ?? "";
  const same = await c.find({ ownerId: userId, name: src.name, brand: brand ? brand : { $in: ["", null] } } as never).toArray();
  const found = same.find((f) => sameValues(f.per100g, src.per100g));
  if (found) return found._id;
  const now = new Date().toISOString();
  const food: Food = {
    _id: randomUUID(),
    ownerId: userId,
    visibility: "private",
    source: "user",
    name: await freeName(db, userId, { kind: "food", name: src.name, brand }),
    ...(brand ? { brand } : {}),
    servings: src.servings,
    ...(src.defaultServing ? { defaultServing: src.defaultServing } : {}),
    per100g: src.per100g,
    ...(src.referenceGrams ? { referenceGrams: src.referenceGrams } : {}),
    ...(src.quality && Object.keys(src.quality).length ? { quality: src.quality } : {}),
    hidden: true,
    verified: false,
    createdAt: now,
    updatedAt: now,
  };
  await c.insertOne(food);
  return food._id;
}

/**
 * "Salvar nos meus itens": cria uma receita da pessoa a partir de uma receita publicada. Cada ingrediente
 * vira (ou reaproveita) um alimento dela; receitas dentro da receita viram um alimento com os valores já
 * calculados. A cópia é independente: sem vínculo com a original, editável, e não muda se o autor mudar ou apagar a dele.
 */
export async function copyPublicRecipe(db: Db, viewerId: string, id: string): Promise<ResolvedRecipe> {
  const raw = await collections(db).recipes.findOne({ _id: id, publishedAt: { $exists: true }, takenDownAt: { $exists: false } });
  if (!raw) throw new HttpError(404, "Receita não encontrada");
  const author = await visibleAuthor(db, viewerId, { _id: raw.ownerId });
  if (author._id === viewerId) throw new HttpError(400, "Esta receita já é sua.");
  const resolved = await getRecipe(db, author._id, id);
  const foodIds = raw.ingredients.filter((i) => i.type === "food").map((i) => i.refId);
  const foods = foodIds.length ? await collections(db).foods.find({ $and: [{ _id: { $in: foodIds } }, visibleTo(author._id)] }).toArray() : [];
  const byId = new Map(foods.map((f) => [f._id, f]));

  const ingredients: RecipeIngredient[] = [];
  for (const [n, ing] of raw.ingredients.entries()) {
    const r = resolved.ingredients[n]!;
    if (r.missing) continue; // o original já não existe: não entra na cópia
    if (ing.type === "food") {
      const f = byId.get(ing.refId);
      if (!f) continue;
      const refId = await ensureFood(db, viewerId, { name: f.name, brand: f.brand, per100g: f.per100g, servings: f.servings, defaultServing: f.defaultServing, referenceGrams: f.referenceGrams, quality: f.quality });
      ingredients.push({ type: "food", refId, grams: ing.grams, ...(ing.serving ? { serving: ing.serving } : {}) });
    } else {
      const refId = await ensureFood(db, viewerId, { name: r.name, per100g: r.per100g, servings: [{ name: "100 g", grams: 100 }] });
      ingredients.push({ type: "food", refId, grams: ing.grams });
    }
  }
  if (!ingredients.length) throw new HttpError(409, "Esta receita não tem ingredientes que possam ser copiados.");
  return createRecipe(db, viewerId, { name: raw.name, description: raw.description, servings: raw.servings, cookedWeightG: raw.cookedWeightG, ingredients }, {}, true);
}
