import { createHash, randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import {
  foodProteinScore,
  recipeQuality,
  recipeTotals,
  wouldCreateCycle,
  ZERO_NUTRIENTS,
  type DiaryEntry,
  type Food,
  type Recipe,
  type RecipeIngredient,
  type RecipeSnapshot,
  type ResolvedIngredient,
  type ResolvedRecipe,
} from "@fit-happens/shared";
import { createEntry, deleteEntries } from "./diary.ts";
import { nutrientsHash, refreshEntryFood, withFoodStatus } from "./foodStatus.ts";
import { termRegex, visibleTo } from "./foods.ts";
import { requireCreator } from "./creators.ts";
import { HttpError } from "./http.ts";
import { recipesUsing, syncLaunchedNames } from "./myFoods.ts";
import { assertNameFree, freeName } from "./names.ts";
import { collections } from "./mongodb.ts";

/**
 * Receitas ("Minhas Receitas"). Ingredientes podem ser alimentos ou outras
 * receitas do usuário (aninhadas, sem ciclo). Os nutrientes são calculados na
 * leitura: soma dos ingredientes ÷ peso da receita pronta, por 100 g.
 */

export interface RecipeInput {
  /** Id gerado no aparelho (criar sem conexão e reenviar sem duplicar). */
  clientId?: string;
  name: string;
  description?: string | null;
  ingredients: RecipeIngredient[];
  servings: number;
  cookedWeightG?: number | null;
  copiedFrom?: string;
}
export type RecipePatch = Partial<Omit<RecipeInput, "copiedFrom">>;

/** Receitas do usuário e os alimentos que elas usam, para resolver receitas aninhadas. */
interface Graph {
  recipes: Map<string, Recipe>;
  foods: Map<string, Food>;
}

async function loadGraph(db: Db, userId: string, extraFoodIds: string[] = []): Promise<Graph> {
  const c = collections(db);
  const recipes = await c.recipes.find({ ownerId: userId }).toArray();
  const foodIds = new Set(extraFoodIds);
  for (const r of recipes) for (const i of r.ingredients) if (i.type === "food") foodIds.add(i.refId);
  const foods = foodIds.size
    ? await c.foods.find({ $and: [{ _id: { $in: [...foodIds] } }, visibleTo(userId)] }).toArray()
    : [];
  return { recipes: new Map(recipes.map((r) => [r._id, r])), foods: new Map(foods.map((f) => [f._id, f])) };
}

const foodName = (f: Food) => (f.brand ? `${f.name} (${f.brand})` : f.name);

function resolveIngredient(graph: Graph, ing: RecipeIngredient, memo: Map<string, ResolvedRecipe>, stack: Set<string>): ResolvedIngredient {
  if (ing.type === "food") {
    const food = graph.foods.get(ing.refId);
    if (!food) return { ...ing, name: "Alimento removido", per100g: { ...ZERO_NUTRIENTS }, missing: true };
    return {
      ...ing,
      name: foodName(food),
      origin: { source: food.source, ownerId: food.ownerId, ...(food.brand ? { brand: food.brand } : {}) },
      per100g: food.per100g,
      proteinScore: foodProteinScore(food),
      ...(food.quality?.category ? { category: food.quality.category } : {}),
    };
  }
  const recipe = graph.recipes.get(ing.refId);
  if (!recipe || stack.has(recipe._id)) return { ...ing, name: "Receita removida", per100g: { ...ZERO_NUTRIENTS }, missing: true };
  const nested = resolve(graph, recipe, memo, stack);
  return { ...ing, name: nested.name, per100g: nested.per100g, proteinScore: nested.quality.proteinScore };
}

function resolve(graph: Graph, recipe: Recipe, memo = new Map<string, ResolvedRecipe>(), stack = new Set<string>()): ResolvedRecipe {
  const cached = memo.get(recipe._id);
  if (cached) return cached;
  stack.add(recipe._id);
  const ingredients = recipe.ingredients.map((i) => resolveIngredient(graph, i, memo, stack));
  stack.delete(recipe._id);
  const totals = recipeTotals(ingredients, recipe.servings, recipe.cookedWeightG);
  const resolved: ResolvedRecipe = {
    ...recipe,
    ingredients,
    totalRawG: totals.totalRawG,
    totalWeightG: totals.totalWeightG,
    servingGrams: totals.servingGrams,
    per100g: totals.per100g,
    quality: recipeQuality(ingredients, totals.per100g),
  };
  memo.set(recipe._id, resolved);
  return resolved;
}

/**
 * Receitas do usuário, calculadas. `query`: cada termo precisa aparecer no nome da receita ou no nome de
 * um ingrediente. `uses`: só as que têm esse alimento ou receita como ingrediente direto.
 */
export async function listRecipes(db: Db, userId: string, query = "", uses?: string): Promise<ResolvedRecipe[]> {
  const graph = await loadGraph(db, userId);
  const terms = query.trim().split(/\s+/).filter(Boolean).slice(0, 6).map(termRegex);
  const memo = new Map<string, ResolvedRecipe>();
  return [...graph.recipes.values()]
    .filter((r) => !uses || r.ingredients.some((i) => i.refId === uses))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"))
    .map((r) => resolve(graph, r, memo))
    .filter((r) => terms.every((t) => t.test(r.name) || r.ingredients.some((i) => t.test(i.name))));
}

export async function getRecipe(db: Db, userId: string, id: string): Promise<ResolvedRecipe> {
  const graph = await loadGraph(db, userId);
  const recipe = graph.recipes.get(id);
  if (!recipe) throw new HttpError(404, "Receita não encontrada");
  return resolve(graph, recipe);
}

/**
 * Publica a receita no perfil do criador. Só criador aprovado, só receita do próprio dono, e o perfil
 * público precisa estar ligado. Publicar de novo não muda a data. Não mexe em `updatedAt` (não é edição).
 */
export async function publishRecipe(db: Db, userId: string, id: string): Promise<ResolvedRecipe> {
  await requireCreator(db, userId);
  const user = await collections(db).users.findOne({ _id: userId }, { projection: { profile: 1 } });
  if (!user?.profile?.public) throw new HttpError(409, "Ligue o perfil público em Conta › Perfil público para publicar receitas.");
  const res = await collections(db).recipes.updateOne({ _id: id, ownerId: userId, publishedAt: { $exists: false } }, { $set: { publishedAt: new Date().toISOString() } });
  if (res.matchedCount === 0 && !(await collections(db).recipes.findOne({ _id: id, ownerId: userId }, { projection: { _id: 1 } }))) {
    throw new HttpError(404, "Receita não encontrada");
  }
  return getRecipe(db, userId, id);
}

/** Tira a receita do perfil. Quem já copiou mantém a cópia. Não exige ser criador (quem perdeu a aprovação consegue despublicar). */
export async function unpublishRecipe(db: Db, userId: string, id: string): Promise<ResolvedRecipe> {
  const res = await collections(db).recipes.updateOne({ _id: id, ownerId: userId }, { $unset: { publishedAt: "" } });
  if (res.matchedCount === 0) throw new HttpError(404, "Receita não encontrada");
  return getRecipe(db, userId, id);
}

/** Confere se os ingredientes existem e se a receita não passaria a conter a si mesma. */
async function checkIngredients(db: Db, userId: string, recipeId: string, ingredients: RecipeIngredient[]): Promise<void> {
  const foodIds = ingredients.filter((i) => i.type === "food").map((i) => i.refId);
  const graph = await loadGraph(db, userId, foodIds);
  for (const i of ingredients) {
    if (i.type === "food" && !graph.foods.has(i.refId)) throw new HttpError(404, "Ingrediente não encontrado");
    if (i.type === "recipe" && !graph.recipes.has(i.refId)) throw new HttpError(404, "Receita do ingrediente não encontrada");
  }
  const children = (id: string) =>
    (graph.recipes.get(id)?.ingredients ?? []).filter((i) => i.type === "recipe").map((i) => i.refId);
  if (wouldCreateCycle(recipeId, ingredients, children)) {
    throw new HttpError(400, "Uma receita não pode conter ela mesma (nem por outra receita)");
  }
}

export async function createRecipe(db: Db, userId: string, input: RecipeInput, extra: Partial<Recipe> = {}, systemName = false): Promise<ResolvedRecipe> {
  if (input.clientId) {
    const existing = await collections(db).recipes.findOne({ _id: input.clientId });
    if (existing) {
      if (existing.ownerId !== userId) throw new HttpError(409, "Id já usado");
      return getRecipe(db, userId, existing._id);
    }
  }
  const _id = input.clientId ?? randomUUID();
  await checkIngredients(db, userId, _id, input.ingredients);
  if (input.copiedFrom && !(await collections(db).recipes.findOne({ _id: input.copiedFrom, ownerId: userId }))) {
    throw new HttpError(404, "Receita de origem não encontrada");
  }
  // Cópias e receitas feitas pelo sistema ajustam o nome sozinhas; criar do zero com nome repetido é recusado.
  const systemMade = !!input.copiedFrom || "fromDiary" in extra || systemName;
  const name = systemMade ? await freeName(db, userId, { kind: "recipe", name: input.name }) : input.name;
  if (!systemMade) await assertNameFree(db, userId, { kind: "recipe", name });
  const now = new Date().toISOString();
  const recipe: Recipe = {
    _id,
    ownerId: userId,
    name,
    ingredients: input.ingredients,
    servings: input.servings,
    ...(input.description?.trim() ? { description: input.description.trim() } : {}),
    ...(input.cookedWeightG ? { cookedWeightG: input.cookedWeightG } : {}),
    ...(input.copiedFrom ? { copiedFrom: input.copiedFrom } : {}),
    ...extra,
    createdAt: now,
    updatedAt: now,
  };
  await collections(db).recipes.insertOne(recipe);
  return getRecipe(db, userId, _id);
}

export async function updateRecipe(db: Db, userId: string, id: string, patch: RecipePatch): Promise<ResolvedRecipe> {
  if (Object.keys(patch).length === 0) throw new HttpError(400, "Nada para alterar");
  const c = collections(db).recipes;
  if (!(await c.findOne({ _id: id, ownerId: userId }, { projection: { _id: 1 } }))) throw new HttpError(404, "Receita não encontrada");
  if (patch.ingredients) await checkIngredients(db, userId, id, patch.ingredients);
  if (typeof patch.name === "string") {
    const current = await c.findOne({ _id: id, ownerId: userId }, { projection: { name: 1 } });
    if (patch.name.trim() !== current?.name) await assertNameFree(db, userId, { kind: "recipe", name: patch.name.trim() }, id);
  }
  const $set: Partial<Recipe> = { updatedAt: new Date().toISOString() };
  const $unset: Record<string, ""> = {};
  for (const [key, value] of Object.entries(patch)) {
    const empty = value === null || (key === "description" && typeof value === "string" && !value.trim());
    if (empty) $unset[key] = "";
    else ($set as Record<string, unknown>)[key] = typeof value === "string" ? value.trim() : value;
  }
  await c.updateOne({ _id: id, ownerId: userId }, Object.keys($unset).length ? { $set, $unset } : { $set });
  // Nome e descritivo acompanham nos lançamentos; valores não (o lançamento fica "desatualizado").
  const entrySet: Record<string, string> = {};
  const entryUnset: Record<string, ""> = {};
  if (typeof $set.name === "string") entrySet["snapshot.name"] = $set.name;
  if (typeof $set.description === "string") entrySet["snapshot.recipe.description"] = $set.description;
  if ("description" in $unset) entryUnset["snapshot.recipe.description"] = "";
  if (Object.keys(entrySet).length || Object.keys(entryUnset).length) {
    await collections(db).diaryEntries.updateMany(
      { ownerId: userId, type: "recipe", refId: id },
      { ...(Object.keys(entrySet).length ? { $set: entrySet } : {}), ...(Object.keys(entryUnset).length ? { $unset: entryUnset } : {}) },
    );
  }
  // Receita usada como ingrediente de outras receitas lançadas: o nome acompanha lá também.
  if (typeof $set.name === "string") await syncLaunchedNames(db, userId, "recipe", id, $set.name);
  return getRecipe(db, userId, id);
}

export async function deleteRecipe(db: Db, userId: string, id: string): Promise<void> {
  const c = collections(db);
  const recipe = await c.recipes.findOne({ _id: id, ownerId: userId });
  if (!recipe) throw new HttpError(404, "Receita não encontrada");
  const usedIn = await recipesUsing(db, userId, "recipe", id);
  if (usedIn.length) throw new HttpError(409, `Esta receita é ingrediente de: ${usedIn.join(", ")}`);
  await c.deletedItems.replaceOne(
    { _id: `recipe:${id}` },
    { ownerId: userId, kind: "recipe", doc: recipe, deletedAt: new Date() },
    { upsert: true },
  );
  await c.recipes.deleteOne({ _id: id, ownerId: userId });
}

export async function restoreRecipe(db: Db, userId: string, id: string): Promise<ResolvedRecipe> {
  const c = collections(db);
  const item = await c.deletedItems.findOne({ _id: `recipe:${id}`, ownerId: userId, kind: "recipe" });
  if (!item) throw new HttpError(404, "Nada para desfazer");
  const { _id, ...fields } = item.doc as Recipe;
  await c.recipes.updateOne({ _id }, { $setOnInsert: fields }, { upsert: true });
  await c.deletedItems.deleteOne({ _id: item._id });
  return getRecipe(db, userId, id);
}

// ----- Receitas no Diário -----

/** Snapshot de uma receita para um lançamento (nome, nutrientes e composição congelados). */
export async function recipeSnapshot(db: Db, userId: string, recipeId: string): Promise<{ name: string; per100g: ResolvedRecipe["per100g"]; recipe: RecipeSnapshot }> {
  const r = await getRecipe(db, userId, recipeId).catch((e: unknown) => {
    if (e instanceof HttpError && e.status === 404) throw new HttpError(404, "Receita não encontrada");
    throw e;
  });
  return snapshotOf(r);
}

function snapshotOf(r: ResolvedRecipe): { name: string; per100g: ResolvedRecipe["per100g"]; recipe: RecipeSnapshot } {
  return {
    name: r.name,
    per100g: r.per100g,
    recipe: {
      servings: r.servings,
      totalWeightG: r.totalWeightG,
      servingGrams: r.servingGrams,
      ingredients: r.ingredients,
      ...(r.description ? { description: r.description } : {}),
      sourceHash: recipeHash(r),
      compositionHash: nutrientsHash(r.per100g),
    },
  };
}

/**
 * Impressão digital dos valores de uma receita: muda quando ingredientes,
 * quantidades, rendimento, peso pronto ou os nutrientes (de um alimento ou
 * receita usado dentro dela) mudam. Nome e descritivo não entram.
 */
export function recipeHash(r: { servings: number; totalWeightG: number; ingredients: { type: string; refId: string; grams: number }[]; per100g: object }): string {
  const round = (n: unknown) => (typeof n === "number" ? Math.round(n * 1000) / 1000 : n);
  const per100g = Object.fromEntries(
    Object.entries(r.per100g)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [k, round(v)]),
  );
  const data = {
    servings: round(r.servings),
    totalWeightG: round(r.totalWeightG),
    ingredients: r.ingredients.map((i) => [i.type, i.refId, round(i.grams)]),
    per100g,
  };
  return createHash("sha1").update(JSON.stringify(data)).digest("hex").slice(0, 16);
}

/** Mesma composição por 100 g, a menos do arredondamento do peso do prato (0,1 g) que o ajuste faz. */
function sameComposition(a: ResolvedRecipe["per100g"], b: ResolvedRecipe["per100g"]): boolean {
  const x = a as unknown as Record<string, number | undefined>;
  const y = b as unknown as Record<string, number | undefined>;
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].every((k) => {
    const u = x[k];
    const v = y[k];
    if (typeof u !== "number" && typeof v !== "number") return true;
    const p = typeof u === "number" ? u : 0;
    const q = typeof v === "number" ? v : 0;
    return Math.abs(p - q) <= Math.max(0.005 * Math.max(Math.abs(p), Math.abs(q)), 0.01);
  });
}

/**
 * Marca os lançamentos de receita "personalizados" ("custom": a composição do lançamento difere da
 * receita salva, seja porque foi ajustada ao lançar ou depois, seja porque a receita salva mudou
 * depois do lançamento) ou cuja receita original foi excluída ("deleted"). `recipeChanged` indica
 * que a receita salva mudou desde o lançamento (é ele que "Atualizar lançamentos" lista).
 * Não grava nada: é calculado na leitura.
 */
export async function withRecipeStatus(db: Db, userId: string, entries: DiaryEntry[]): Promise<DiaryEntry[]> {
  const recipeEntries = entries.filter((e) => e.type === "recipe" && e.snapshot.recipe);
  if (!recipeEntries.length) return withFoodStatus(db, userId, entries);
  const graph = await loadGraph(db, userId);
  const memo = new Map<string, ResolvedRecipe>();
  const hashes = new Map<string, string | null>();
  const per100gs = new Map<string, ResolvedRecipe["per100g"]>();
  const per100gOf = (id: string) => (hashOf(id), per100gs.get(id));
  const hashOf = (id: string) => {
    if (!hashes.has(id)) {
      const recipe = graph.recipes.get(id);
      const per100g = recipe ? resolve(graph, recipe, memo).per100g : null;
      if (per100g) per100gs.set(id, per100g);
      hashes.set(id, per100g ? nutrientsHash(per100g) : null);
    }
    return hashes.get(id)!;
  };
  const mapped: DiaryEntry[] = entries.map((e) => {
    if (e.type !== "recipe" || !e.snapshot.recipe) return e;
    const current = hashOf(e.refId);
    if (current === null) return { ...e, recipeStatus: "deleted" };
    // Só a composição por 100 g conta (macros e micronutrientes). Lançamentos antigos, sem o selo,
    // usam os valores guardados; um já ajustado "só neste lançamento" e sem selo não é marcado.
    const launched = e.snapshot.recipe.compositionHash ?? (e.snapshot.recipe.customized ? current : nutrientsHash(e.snapshot.per100g));
    const customized = !!e.snapshot.recipe.customized;
    // Cada lançamento é comparado com a receita de agora: igual não tem etiqueta, diferente tem. Um prato
    // ajustado só neste lançamento compara a própria composição (a receita pode ter vindo até ele depois).
    const differs = customized ? !sameComposition(e.snapshot.per100g, per100gOf(e.refId)!) : launched !== current;
    if (!differs) return e;
    return { ...e, recipeStatus: "custom", ...(launched !== current ? { recipeChanged: true } : {}) };
  });
  return withFoodStatus(db, userId, mapped);
}

/**
 * "Atualizar lançamento": troca a composição pela da receita atual. Os gramas ficam como estavam, exceto
 * quando o lançamento era exatamente N porções da receita (1 porção = 310 g e a receita passou a pesar
 * 295 g): aí continua sendo N porções da receita nova, e o prato mostra os ingredientes da receita
 * (200, 85 e 10 g), não os valores escalados pela diferença de peso (210, 89 e 11 g).
 * `rescale: false` mantém sempre os gramas (usado ao aplicar o lançamento à receita).
 */
export async function refreshEntryRecipe(db: Db, userId: string, entryId: string, { rescale = true }: { rescale?: boolean } = {}): Promise<DiaryEntry> {
  const c = collections(db).diaryEntries;
  const entry = await c.findOne({ _id: entryId, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  if (entry.type !== "recipe") throw new HttpError(400, "Só lançamentos de receita podem ser atualizados");
  const snapshot = await recipeSnapshot(db, userId, entry.refId);
  const before = entry.snapshot.recipe;
  const wasPortions =
    rescale && !!before && entry.serving?.name === "porção" && entry.serving.quantity > 0 && Math.abs(entry.grams - entry.serving.quantity * before.servingGrams) <= 0.6;
  const grams = wasPortions && snapshot.recipe.servingGrams > 0 ? Math.round(entry.serving!.quantity * snapshot.recipe.servingGrams * 10) / 10 : entry.grams;
  return (await c.findOneAndUpdate({ _id: entryId, ownerId: userId }, { $set: { snapshot, grams } }, { returnDocument: "after" }))!;
}

/**
 * "Salvar versão lançada": cria uma receita com a composição do lançamento
 * (sem mexer na original) e liga o lançamento a ela, que deixa de ficar desatualizado.
 */
export async function recipeFromEntry(db: Db, userId: string, input: { entryId: string; name: string }): Promise<{ recipe: ResolvedRecipe; entry: DiaryEntry }> {
  const c = collections(db).diaryEntries;
  const entry = await c.findOne({ _id: input.entryId, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  const snap = entry.snapshot.recipe;
  if (entry.type !== "recipe" || !snap) throw new HttpError(400, "Só lançamentos de receita viram receita");
  const kept = snap.ingredients.filter((i) => !i.missing);
  const ingredients: RecipeIngredient[] = kept.map((i) => ({ type: i.type, refId: i.refId, grams: i.grams, ...(i.serving ? { serving: i.serving } : {}) }));
  const rawG = ingredients.reduce((t, i) => t + i.grams, 0);
  const recipe = await createRecipe(db, userId, {
    name: input.name,
    servings: snap.servings,
    ingredients,
    description: snap.description ?? null,
    cookedWeightG: Math.abs(snap.totalWeightG - rawG) > 0.5 ? snap.totalWeightG : null,
  }, {}, true).catch((e: unknown) => {
    if (e instanceof HttpError && e.status === 404) throw new HttpError(400, "Algum ingrediente não existe mais como alimento ou receita");
    throw e;
  });
  const snapshot = snapshotOf(recipe);
  const updated = await c.findOneAndUpdate(
    { _id: entry._id, ownerId: userId },
    { $set: { refId: recipe._id, snapshot } },
    { returnDocument: "after" },
  );
  return { recipe, entry: updated! };
}

/**
 * Ajusta a composição de uma receita só neste lançamento. `plate` traz quanto
 * de cada ingrediente (cru) foi para o prato. O lançamento passa a ser esse
 * prato: o peso dele é a soma do prato × (peso pronto ÷ peso cru da receita),
 * e o snapshot vira uma receita de 1 porção com esses ingredientes.
 */
export async function customizeSnapshot(
  db: Db,
  userId: string,
  snapshot: { name: string; recipe: RecipeSnapshot },
  plate: { type: "food" | "recipe"; refId: string; grams: number }[],
): Promise<{ snapshot: { name: string; per100g: ResolvedRecipe["per100g"]; recipe: RecipeSnapshot }; grams: number }> {
  const base = snapshot.recipe;
  const known = new Map(base.ingredients.map((i) => [`${i.type}:${i.refId}`, i]));
  const missing = plate.filter((p) => !known.has(`${p.type}:${p.refId}`));
  if (missing.length) {
    const graph = await loadGraph(db, userId, missing.filter((m) => m.type === "food").map((m) => m.refId));
    for (const m of missing) {
      const ing = resolveIngredient(graph, { type: m.type, refId: m.refId, grams: 0 }, new Map(), new Set());
      if (ing.missing) throw new HttpError(404, "Ingrediente não encontrado");
      known.set(`${m.type}:${m.refId}`, ing);
    }
  }
  const ingredients: ResolvedIngredient[] = plate.map((p) => {
    const { serving: _s, ...ing } = known.get(`${p.type}:${p.refId}`)!;
    return { ...ing, grams: p.grams };
  });
  const baseRaw = base.ingredients.reduce((t, i) => t + i.grams, 0);
  const cookFactor = baseRaw > 0 && base.totalWeightG > 0 ? base.totalWeightG / baseRaw : 1;
  const plateRaw = ingredients.reduce((t, i) => t + i.grams, 0);
  if (plateRaw <= 0) throw new HttpError(400, "O prato precisa de pelo menos um ingrediente com quantidade");
  const grams = Math.round(plateRaw * cookFactor * 10) / 10;
  const totals = recipeTotals(ingredients, 1, grams);
  return {
    snapshot: {
      name: snapshot.name,
      per100g: totals.per100g,
      recipe: { ...base, servings: 1, totalWeightG: grams, servingGrams: grams, ingredients, customized: true },
    },
    grams,
  };
}

/**
 * "Agrupar como receita": cria uma receita com os itens do Diário (alimentos ou
 * receitas, nas quantidades lançadas). Com `replace`, troca os itens por um
 * lançamento da receita (todas as porções) na refeição do primeiro item.
 */
export async function recipeFromDiary(
  db: Db,
  userId: string,
  input: { ids: string[]; name: string; servings: number; replace: boolean },
): Promise<{ recipe: ResolvedRecipe; entry: DiaryEntry | null; removed: string[] }> {
  const c = collections(db);
  const found = await c.diaryEntries.find({ _id: { $in: input.ids }, ownerId: userId }).toArray();
  if (found.length !== new Set(input.ids).size) throw new HttpError(404, "Lançamento não encontrado");
  const order = new Map(input.ids.map((id, i) => [id, i]));
  const entries = found.sort((a, b) => order.get(a._id)! - order.get(b._id)!);
  const ingredients: RecipeIngredient[] = entries.map((e) => {
    if (e.type !== "food" && e.type !== "recipe") throw new HttpError(400, `"${e.snapshot.name}" não pode virar ingrediente`);
    return { type: e.type, refId: e.refId, grams: e.grams, ...(e.serving ? { serving: e.serving } : {}) };
  });
  const recipe = await createRecipe(db, userId, { name: input.name, servings: input.servings, ingredients }, { fromDiary: true }).catch(
    (e: unknown) => {
      if (e instanceof HttpError && e.status === 404) throw new HttpError(400, "Algum item não existe mais como alimento ou receita");
      throw e;
    },
  );
  if (!input.replace) return { recipe, entry: null, removed: [] };
  const first = entries[0]!;
  await deleteEntries(db, userId, input.ids);
  const entry = await createEntry(db, userId, {
    date: first.date,
    mealSlotId: first.mealSlotId,
    type: "recipe",
    refId: recipe._id,
    grams: recipe.totalWeightG,
    serving: { name: "porção", quantity: input.servings },
  });
  return { recipe, entry, removed: input.ids };
}


// ----- Lançamento × receita original -----

/** Liga o lançamento a uma receita do usuário e traz a composição dela (sem mexer nos gramas). */
export async function relinkEntryToRecipe(db: Db, userId: string, entryId: string, recipeId: string): Promise<DiaryEntry> {
  const c = collections(db).diaryEntries;
  const entry = await c.findOne({ _id: entryId, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  if (entry.type !== "recipe") throw new HttpError(400, "Só lançamentos de receita podem ser religados");
  const snapshot = await recipeSnapshot(db, userId, recipeId);
  return (await c.findOneAndUpdate({ _id: entryId, ownerId: userId }, { $set: { refId: recipeId, snapshot } }, { returnDocument: "after" }))!;
}

/** Ingredientes do lançamento, na escala da receita inteira (para virar receita ou atualizar a original). */
function entryAsRecipe(entry: DiaryEntry, current?: ResolvedRecipe) {
  const snap = entry.snapshot.recipe;
  if (entry.type !== "recipe" || !snap) throw new HttpError(400, "Só lançamentos de receita viram receita");
  const kept = snap.ingredients.filter((i) => !i.missing);
  const round1 = (n: number) => Math.round(n * 10) / 10;
  // Prato ajustado: os gramas estão na escala do que foi comido; leva para a receita inteira.
  const scale = snap.customized && current && entry.grams > 0 ? current.totalWeightG / entry.grams : 1;
  const ingredients: RecipeIngredient[] = kept.map((i) => ({
    type: i.type,
    refId: i.refId,
    grams: round1(i.grams * scale),
    ...(i.serving ? { serving: i.serving } : {}),
  }));
  const rawG = ingredients.reduce((t, i) => t + i.grams, 0);
  if (snap.customized && current) {
    return { ingredients, servings: current.servings, cookedWeightG: current.totalWeightG !== rawG ? current.totalWeightG : null, description: snap.description ?? null };
  }
  return {
    ingredients,
    servings: snap.servings,
    cookedWeightG: Math.abs(snap.totalWeightG - rawG) > 0.5 ? snap.totalWeightG : null,
    description: snap.description ?? null,
  };
}

/**
 * Rascunho de "Criar nova receita a partir deste lançamento": nada é gravado. Devolve a
 * composição e, se já existir uma receita sua idêntica, ela em `existing`.
 */
export async function draftFromEntry(db: Db, userId: string, entryId: string) {
  const entry = await collections(db).diaryEntries.findOne({ _id: entryId, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  const current = await getRecipe(db, userId, entry.refId).catch(() => undefined);
  const draft = entryAsRecipe(entry, current);
  const [, m, d] = entry.date.split("-");
  const y = entry.date.slice(0, 4);
  const name = `[${d}/${m}/${y}] ${entry.snapshot.name.replace(/^\[\d{2}\/\d{2}\/\d{4}\]\s*/, "")}`.slice(0, 120);
  // Receita idêntica já existente: mesmos ingredientes, quantidades e rendimento.
  const key = (list: { type: string; refId: string; grams: number }[]) =>
    JSON.stringify([...list].map((i) => [i.type, i.refId, Math.round(i.grams * 10) / 10]).sort());
  const target = key(draft.ingredients);
  // Ingredientes com nome e valores (a tela de receita trabalha com eles resolvidos).
  const graph = await loadGraph(db, userId, draft.ingredients.filter((i) => i.type === "food").map((i) => i.refId));
  const memo = new Map<string, ResolvedRecipe>();
  const resolved = draft.ingredients.map((i) => resolveIngredient(graph, i, memo, new Set()));
  const mine = await listRecipes(db, userId);
  const same = mine.find(
    (r) => key(r.ingredients.filter((i) => !i.missing)) === target && Math.abs(r.servings - draft.servings) < 0.001,
  );
  return { draft: { name, ...draft, ingredients: resolved }, existing: same ? { _id: same._id, name: same.name } : null };
}

/** "Atualizar a receita com este lançamento": a receita passa a ter a composição do lançamento. */
export async function applyEntryToRecipe(db: Db, userId: string, recipeId: string, entryId: string): Promise<{ recipe: ResolvedRecipe; entry: DiaryEntry }> {
  const entry = await collections(db).diaryEntries.findOne({ _id: entryId, ownerId: userId });
  if (!entry) throw new HttpError(404, "Lançamento não encontrado");
  if (entry.type !== "recipe" || entry.refId !== recipeId) throw new HttpError(400, "Este lançamento não é desta receita");
  const current = await getRecipe(db, userId, recipeId);
  const next = entryAsRecipe(entry, current);
  const recipe = await updateRecipe(db, userId, recipeId, {
    ingredients: next.ingredients,
    servings: next.servings,
    cookedWeightG: next.cookedWeightG,
  });
  // O lançamento passa a refletir a receita (que agora tem a composição dele).
  const updated = await refreshEntryRecipe(db, userId, entryId, { rescale: false });
  return { recipe, entry: updated };
}

/** "Atualizar" vários lançamentos de receita com a versão atual (os que não existirem são ignorados). */
export async function refreshEntries(db: Db, userId: string, ids: string[]): Promise<number> {
  let done = 0;
  for (const id of ids) {
    try {
      const entry = await collections(db).diaryEntries.findOne({ _id: id, ownerId: userId });
      if (entry?.type === "food") await refreshEntryFood(db, userId, id);
      else await refreshEntryRecipe(db, userId, id);
      done += 1;
    } catch (e) {
      if (!(e instanceof HttpError)) throw e;
    }
  }
  return done;
}

export interface UsageRow {
  _id: string;
  date: string;
  mealSlotId: string;
  grams: number;
  /** Nome do lançamento (a receita lançada, ou o alimento). */
  name: string;
  /** Quando o item entrou por dentro de uma receita lançada: o nome dela. */
  viaRecipe?: string;
  /** "outdated": alimento cujos valores mudaram; "custom": receita personalizada; "deleted": item original excluído. */
  status?: "outdated" | "custom" | "deleted";
  customized?: boolean;
  /** Receita lançada cuja receita salva mudou depois do lançamento. */
  recipeChanged?: boolean;
}

/**
 * "Onde foi usado": lançamentos do item (direto ou como ingrediente de uma receita lançada),
 * em janelas por data. `dir` "past": de `from` para trás (inclusive); "future": depois de `from`.
 * Com `onlyOutdated`, só as receitas lançadas que estão desatualizadas (todas as datas).
 */
export async function itemUsage(
  db: Db,
  userId: string,
  q: { type: "food" | "recipe"; id: string; dir: "past" | "future"; from: string; limit: number; onlyOutdated?: boolean },
): Promise<{ rows: UsageRow[]; more: boolean }> {
  const c = collections(db).diaryEntries;
  const match = {
    ownerId: userId,
    $or: [
      { refId: q.id, ...(q.type === "recipe" ? { type: "recipe" as const } : { type: { $ne: "recipe" as const } }) },
      { "snapshot.recipe.ingredients": { $elemMatch: { type: q.type, refId: q.id } } },
    ],
  };
  const dateFilter = q.onlyOutdated ? {} : q.dir === "past" ? { date: { $lte: q.from } } : { date: { $gt: q.from } };
  const sort = q.dir === "past" || q.onlyOutdated ? -1 : 1;
  const found = await c
    .find({ ...match, ...dateFilter })
    .sort({ date: sort, createdAt: sort })
    .limit(q.onlyOutdated ? 500 : q.limit + 1)
    .toArray();
  const withStatus = await withRecipeStatus(db, userId, found);
  let rows = withStatus.map<UsageRow>((e) => ({
    _id: e._id,
    date: e.date,
    mealSlotId: e.mealSlotId,
    grams: e.grams,
    name: e.snapshot.name,
    ...(e.type === "recipe" && e.refId !== q.id ? { viaRecipe: e.snapshot.name } : {}),
    ...(e.recipeStatus || e.foodStatus ? { status: (e.recipeStatus ?? e.foodStatus)! } : {}),
    // Só marca "ajustado" quando ainda difere da receita de agora (o app antigo usava este campo para a etiqueta).
    ...(e.snapshot.recipe?.customized && e.recipeStatus === "custom" ? { customized: true } : {}),
    ...(e.recipeChanged ? { recipeChanged: true } : {}),
  }));
  // "Atualizar lançamentos": só os que ficaram para trás (alimento com valores novos ou receita que mudou).
  if (q.onlyOutdated) rows = rows.filter((r) => r.status === "outdated" || r.recipeChanged);
  const more = !q.onlyOutdated && rows.length > q.limit;
  return { rows: more ? rows.slice(0, q.limit) : rows, more };
}
