import { randomUUID } from "node:crypto";
import type { Db, Filter } from "mongodb";
import type { Food, FoodQuality, Nutrients, Serving } from "@fit-happens/shared";
import { nutrientsHash } from "./foodStatus.ts";
import { getVisibleFood, termRegex } from "./foods.ts";
import { HttpError } from "./http.ts";
import { assertNameFree, freeName } from "./names.ts";
import { collections } from "./mongodb.ts";

/** Alimentos próprios do usuário ("Meus Alimentos"): criar, editar, excluir e desfazer. */

export interface FoodInput {
  /** Id gerado no aparelho (lançar/criar sem conexão e reenviar sem duplicar). */
  clientId?: string;
  name: string;
  brand?: string | null;
  barcode?: string | null;
  per100g: Nutrients;
  referenceGrams?: number | null;
  servings: Serving[];
  defaultServing?: string | null;
  quality?: FoodQuality | null;
  copiedFrom?: string;
}

export type FoodPatch = Partial<Omit<FoodInput, "copiedFrom">>;

/** Campos opcionais que aceitam null (= remover). */
const NULLABLE = ["brand", "barcode", "referenceGrams", "defaultServing", "quality"] as const;

/** Tira strings vazias e qualidade vazia (viram "remover o campo"). */
function clean<T extends FoodPatch>(input: T): T {
  const out = { ...input };
  if (typeof out.brand === "string" && !out.brand.trim()) out.brand = null;
  if (out.quality && Object.keys(out.quality).length === 0) out.quality = null;
  return out;
}

function assertDefaultServing(servings: Serving[], defaultServing: string | null | undefined) {
  if (defaultServing && !servings.some((s) => s.name === defaultServing)) {
    throw new HttpError(400, "A porção padrão precisa estar entre as porções do alimento");
  }
}

export async function listMyFoods(db: Db, userId: string, query = ""): Promise<Food[]> {
  const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  const filter: Filter<Food> = terms.length
    ? { $and: [{ ownerId: userId, hidden: { $ne: true } }, ...terms.map((t) => ({ $or: [{ name: termRegex(t) }, { brand: termRegex(t) }] }) as Filter<Food>)] }
    : { ownerId: userId, hidden: { $ne: true } };
  const foods = await collections(db).foods.find(filter).limit(500).toArray();
  return foods.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
}

export async function createFood(db: Db, userId: string, raw: FoodInput): Promise<Food> {
  const input = clean(raw);
  if (raw.clientId) {
    const existing = await collections(db).foods.findOne({ _id: raw.clientId });
    if (existing) {
      if (existing.ownerId !== userId) throw new HttpError(409, "Id já usado");
      return existing;
    }
  }
  assertDefaultServing(input.servings, input.defaultServing);
  if (input.copiedFrom && !(await getVisibleFood(db, userId, input.copiedFrom))) {
    throw new HttpError(404, "Alimento de origem não encontrado");
  }
  // Cópia ajusta o nome sozinha ("Arroz (cópia 2)"); criar do zero com nome repetido é recusado.
  const candidate = { kind: "food" as const, name: input.name, brand: input.brand };
  const name = input.copiedFrom ? await freeName(db, userId, candidate) : input.name;
  if (!input.copiedFrom) await assertNameFree(db, userId, candidate);
  const now = new Date().toISOString();
  const food: Food = {
    _id: raw.clientId ?? randomUUID(),
    ownerId: userId,
    visibility: "private",
    source: "user",
    name,
    servings: input.servings,
    per100g: input.per100g,
    verified: false,
    createdAt: now,
    updatedAt: now,
  };
  for (const key of NULLABLE) {
    if (input[key] != null) (food as unknown as Record<string, unknown>)[key] = input[key];
  }
  if (input.copiedFrom) food.copiedFrom = input.copiedFrom;
  await collections(db).foods.insertOne(food);
  return food;
}

/** Busca um alimento que o usuário pode alterar: os do sistema e de outras pessoas são só leitura. */
async function ownFood(db: Db, userId: string, id: string): Promise<Food> {
  const food = await getVisibleFood(db, userId, id);
  if (!food) throw new HttpError(404, "Alimento não encontrado");
  if (food.ownerId !== userId) throw new HttpError(403, "Só quem cadastrou pode alterar este alimento. Use \"Criar cópia\".");
  return food;
}

export async function updateFood(db: Db, userId: string, id: string, raw: FoodPatch): Promise<Food> {
  const patch = clean(raw);
  if (Object.keys(patch).length === 0) throw new HttpError(400, "Nada para alterar");
  const current = await ownFood(db, userId, id);
  const nextName = patch.name ?? current.name;
  const nextBrand = (patch.brand === undefined ? current.brand : patch.brand) ?? "";
  if (nextName !== current.name || nextBrand !== (current.brand ?? "")) {
    await assertNameFree(db, userId, { kind: "food", name: nextName, brand: nextBrand }, id);
  }
  const servings = patch.servings ?? current.servings;
  const defaultServing = patch.defaultServing === undefined ? current.defaultServing : patch.defaultServing;
  // Porção padrão removida da lista deixa de ser padrão.
  if (patch.servings && defaultServing && !servings.some((s) => s.name === defaultServing) && patch.defaultServing === undefined) {
    patch.defaultServing = null;
  } else {
    assertDefaultServing(servings, defaultServing);
  }

  const $set: Partial<Food> = { updatedAt: new Date().toISOString() };
  const $unset: Record<string, ""> = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) $unset[key] = "";
    else (($set as Record<string, unknown>)[key] = value);
  }
  const food = await collections(db).foods.findOneAndUpdate(
    { _id: id, ownerId: userId },
    Object.keys($unset).length ? { $set, $unset } : { $set },
    { returnDocument: "after" },
  );
  if (!food) throw new HttpError(404, "Alimento não encontrado");
  // Texto acompanha nos lançamentos (o alimento lançado e as receitas que o usam);
  // valores não: as receitas lançadas com ele ficam "desatualizadas".
  if ("name" in patch || "brand" in patch) await syncLaunchedNames(db, userId, "food", id, food.brand ? `${food.name} (${food.brand})` : food.name);
  return food;
}

/**
 * Renomeia um alimento/receita nos lançamentos do Diário: o próprio lançamento
 * (alimento) e os ingredientes das receitas lançadas que o usam.
 */
export async function syncLaunchedNames(db: Db, userId: string, type: "food" | "recipe", id: string, name: string): Promise<void> {
  const c = collections(db).diaryEntries;
  if (type === "food") await c.updateMany({ ownerId: userId, type: "food", refId: id }, { $set: { "snapshot.name": name } });
  await c.updateMany(
    { ownerId: userId, type: "recipe", "snapshot.recipe.ingredients": { $elemMatch: { type, refId: id } } },
    { $set: { "snapshot.recipe.ingredients.$[i].name": name } },
    { arrayFilters: [{ "i.type": type, "i.refId": id }] },
  );
}

/** Nomes das receitas do usuário que usam o item (para não deixar ingrediente órfão). */
export async function recipesUsing(db: Db, userId: string, type: "food" | "recipe", id: string): Promise<string[]> {
  const found = await collections(db)
    .recipes.find({ ownerId: userId, ingredients: { $elemMatch: { type, refId: id } } }, { projection: { name: 1 } })
    .toArray();
  return found.map((r) => r.name);
}

export async function deleteFood(db: Db, userId: string, id: string): Promise<Food> {
  const food = await ownFood(db, userId, id);
  const usedIn = await recipesUsing(db, userId, "food", id);
  if (usedIn.length) throw new HttpError(409, `Este alimento é ingrediente de: ${usedIn.join(", ")}`);
  const c = collections(db);
  await c.deletedItems.replaceOne(
    { _id: `food:${id}` },
    { ownerId: userId, kind: "food", doc: food, deletedAt: new Date() },
    { upsert: true },
  );
  await c.foods.deleteOne({ _id: id, ownerId: userId });
  return food;
}

export async function restoreFood(db: Db, userId: string, id: string): Promise<Food> {
  const c = collections(db);
  const item = await c.deletedItems.findOne({ _id: `food:${id}`, ownerId: userId, kind: "food" });
  if (!item) throw new HttpError(404, "Nada para desfazer");
  const { _id, ...fields } = item.doc as Food;
  await c.foods.updateOne({ _id }, { $setOnInsert: fields }, { upsert: true });
  await c.deletedItems.deleteOne({ _id: item._id });
  return item.doc as Food;
}

/** Lançamento de alimento do usuário (para religar, rascunhar ou aplicar valores). */
async function foodEntry(db: Db, userId: string, entryId: string) {
  const entry = await collections(db).diaryEntries.findOne({ _id: entryId, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  if (entry.type !== "food") throw new HttpError(400, "Só lançamentos de alimento");
  return entry;
}

/** Liga o lançamento a outro alimento do usuário, trazendo nome e valores dele. */
export async function relinkEntryToFood(db: Db, userId: string, entryId: string, foodId: string) {
  const entry = await foodEntry(db, userId, entryId);
  const food = await ownFood(db, userId, foodId);
  const snapshot = { name: food.brand ? `${food.name} (${food.brand})` : food.name, per100g: food.per100g };
  return (await collections(db).diaryEntries.findOneAndUpdate({ _id: entry._id, ownerId: userId }, { $set: { refId: foodId, snapshot } }, { returnDocument: "after" }))!;
}

/**
 * Rascunho de "Criar novo alimento a partir deste lançamento" (nada é gravado): nome com o prefixo
 * "[dd/MM/aaaa] ", os valores do lançamento e as porções/qualidade do alimento atual (se ainda existir).
 * `existing` é um alimento seu com os mesmos valores, se houver ("usar o existente").
 */
export async function draftFoodFromEntry(db: Db, userId: string, entryId: string) {
  const entry = await foodEntry(db, userId, entryId);
  const current = await getVisibleFood(db, userId, entry.refId);
  const [y, m, d] = entry.date.split("-");
  const base = (current?.name ?? entry.snapshot.name).replace(/^\[\d{2}\/\d{2}\/\d{4}\]\s*/, "");
  const draft = {
    name: `[${d}/${m}/${y}] ${base}`.slice(0, 120),
    ...(current?.brand ? { brand: current.brand } : {}),
    per100g: entry.snapshot.per100g,
    servings: current?.servings ?? [],
    ...(current?.defaultServing ? { defaultServing: current.defaultServing } : {}),
    ...(current?.referenceGrams ? { referenceGrams: current.referenceGrams } : {}),
    ...(current?.quality ? { quality: current.quality } : {}),
  };
  const target = nutrientsHash(draft.per100g);
  const same = (await listMyFoods(db, userId)).find((f) => nutrientsHash(f.per100g) === target && f._id !== entry.refId);
  return { draft, existing: same ? { _id: same._id, name: same.name } : null };
}

/** "Atualizar o alimento com este lançamento": leva os valores do lançamento para o alimento. */
export async function applyEntryToFood(db: Db, userId: string, foodId: string, entryId: string): Promise<Food> {
  const entry = await foodEntry(db, userId, entryId);
  if (entry.refId !== foodId) throw new HttpError(400, "Este lançamento não é deste alimento");
  return updateFood(db, userId, foodId, { per100g: entry.snapshot.per100g });
}
