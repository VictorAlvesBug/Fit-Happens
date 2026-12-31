import type { DiaryEntry, Food, Nutrients, ResolvedIngredient, ResolvedRecipe, Serving } from "@fit-happens/shared";
import { foodProteinScore } from "@fit-happens/shared";
import { fmt } from "./format";

/** Apoio às telas de Meus itens (alimentos e receitas). */

/**
 * Os 15 nutrientes controlados (os 4 primeiros obrigatórios, na ordem C, G, P
 * do app) + açúcar adicionado, para a lupa da ANVISA. Os demais seguem a ordem
 * das tabelas nutricionais brasileiras (RDC 429/2020): açúcares, gorduras
 * (saturadas, trans, mono, poli), colesterol, fibra e minerais.
 */
export const NUTRIENT_FIELDS: { key: keyof Nutrients; label: string; short: string; unit: "kcal" | "g" | "mg"; main?: boolean; sub?: boolean }[] = [
  { key: "kcal", label: "Calorias", short: "kcal", unit: "kcal", main: true },
  { key: "carbsTotal", label: "Carboidratos", short: "Carbo (g)", unit: "g", main: true },
  { key: "fat", label: "Gorduras", short: "Gord. (g)", unit: "g", main: true },
  { key: "protein", label: "Proteínas", short: "Prot. (g)", unit: "g", main: true },
  { key: "sugars", label: "Açúcares totais", short: "Açúcares (g)", unit: "g" },
  { key: "addedSugars", label: "Açúcares adicionados", short: "Açúc. adic. (g)", unit: "g", sub: true },
  { key: "saturatedFat", label: "Gorduras saturadas", short: "Saturadas (g)", unit: "g", sub: true },
  { key: "transFat", label: "Gorduras trans", short: "Trans (g)", unit: "g", sub: true },
  { key: "monounsaturatedFat", label: "Gorduras monoinsaturadas", short: "Monoinsat. (g)", unit: "g", sub: true },
  { key: "polyunsaturatedFat", label: "Gorduras poli-insaturadas", short: "Poli-insat. (g)", unit: "g", sub: true },
  { key: "cholesterolMg", label: "Colesterol", short: "Colesterol (mg)", unit: "mg" },
  { key: "fiber", label: "Fibra alimentar", short: "Fibra (g)", unit: "g" },
  { key: "sodiumMg", label: "Sódio", short: "Sódio (mg)", unit: "mg" },
  { key: "potassiumMg", label: "Potássio", short: "Potássio (mg)", unit: "mg" },
  { key: "calciumMg", label: "Cálcio", short: "Cálcio (mg)", unit: "mg" },
  { key: "ironMg", label: "Ferro", short: "Ferro (mg)", unit: "mg" },
];

/** Ordem das tabelas nutricionais brasileiras, para mostrar e preencher valores ("sub" = recuado sob o total). */
const TABLE_ORDER: (keyof Nutrients)[] = [
  "kcal", "carbsTotal", "sugars", "addedSugars", "protein", "fat", "saturatedFat", "transFat",
  "monounsaturatedFat", "polyunsaturatedFat", "cholesterolMg", "fiber", "sodiumMg", "potassiumMg", "calciumMg", "ironMg",
];
export const NUTRIENT_TABLE = TABLE_ORDER.map((k) => NUTRIENT_FIELDS.find((f) => f.key === k)!);

/** "C 3 g · G 8 g · P 4 g". */
export const macroLine = (n: Pick<Nutrients, "carbsTotal" | "fat" | "protein">, decimals = 0) =>
  `C ${fmt(n.carbsTotal, decimals)} g · G ${fmt(n.fat, decimals)} g · P ${fmt(n.protein, decimals)} g`;

/** Porções úteis (sem a "100 g" redundante), com a padrão primeiro. */
export function foodServings(food: Pick<Food, "servings" | "defaultServing">): Serving[] {
  const list = food.servings.filter((s) => !/^100\s*g$/i.test(s.name));
  const i = list.findIndex((s) => s.name === food.defaultServing);
  if (i > 0) list.unshift(...list.splice(i, 1));
  return list;
}

/** Porção mostrada nos cards: a padrão (ou a primeira); sem porções, 100 g. */
export function cardPortion(food: Pick<Food, "servings" | "defaultServing">): { label: string; grams: number } {
  const s = foodServings(food)[0];
  return s ? { label: `1 ${s.name} (${fmt(s.grams)} g)`, grams: s.grams } : { label: "100 g", grams: 100 };
}

export const recipeServing = (r: Pick<ResolvedRecipe, "servingGrams">): Serving => ({ name: "porção", grams: r.servingGrams });

/** Ingrediente pronto para a receita a partir de um alimento. */
export function foodIngredient(food: Food, grams: number, serving?: { name: string; quantity: number }): ResolvedIngredient {
  return {
    type: "food",
    refId: food._id,
    grams,
    ...(serving ? { serving } : {}),
    name: food.brand ? `${food.name} (${food.brand})` : food.name,
    per100g: food.per100g,
    proteinScore: foodProteinScore(food),
    ...(food.quality?.category ? { category: food.quality.category } : {}),
  };
}

/** Lançamento do Diário (alimento ou receita) como ingrediente de uma receita nova. */
export function entryIngredient(e: DiaryEntry): ResolvedIngredient {
  return {
    type: e.type === "recipe" ? "recipe" : "food",
    refId: e.refId,
    grams: e.grams,
    ...(e.serving ? { serving: e.serving } : {}),
    name: e.snapshot.name,
    ...(e.origin ? { origin: e.origin } : {}),
    per100g: e.snapshot.per100g,
  };
}

export function recipeIngredient(recipe: ResolvedRecipe, grams: number, serving?: { name: string; quantity: number }): ResolvedIngredient {
  return {
    type: "recipe",
    refId: recipe._id,
    grams,
    ...(serving ? { serving } : {}),
    name: recipe.name,
    per100g: recipe.per100g,
    proteinScore: recipe.quality.proteinScore,
  };
}

/** "200 g" ou "1 porção (350 g)". */
export function ingredientQty(i: { grams: number; serving?: { name: string; quantity: number } }): string {
  return i.serving ? `${fmt(i.serving.quantity, 2)} ${i.serving.name} (${fmt(i.grams)} g)` : `${fmt(i.grams)} g`;
}

// ----- Escolha de ingrediente (tela /pick-ingredient devolve por callback) -----

/** Rascunho de receita montado em Meus itens ("Agrupar"): a tela de receita nova o recolhe ao abrir. */
export interface RecipeDraft {
  ingredients: ResolvedIngredient[];
  /** Vindo do Diário ("Agrupar"): ao salvar, estes lançamentos são trocados pela receita (no lugar do primeiro). */
  replaceEntries?: DiaryEntry[];
}
let recipeDraft: RecipeDraft | null = null;
export const setRecipeDraft = (d: RecipeDraft) => {
  recipeDraft = d;
};
export const takeRecipeDraft = () => {
  const d = recipeDraft;
  recipeDraft = null;
  return d;
};

type PickHandler = (ingredient: ResolvedIngredient) => void;
let pickHandler: PickHandler | null = null;

/** Registra quem recebe o ingrediente escolhido na tela /pick-ingredient. */
export const onIngredientPicked = (handler: PickHandler) => {
  pickHandler = handler;
};
/** Entrega o ingrediente a quem abriu a busca. O destino fica registrado: dá para escolher vários seguidos. */
export const deliverPickedIngredient = (ingredient: ResolvedIngredient) => {
  pickHandler?.(ingredient);
};
/** A busca de ingredientes fechou: ninguém mais recebe. */
export const clearIngredientPicker = () => {
  pickHandler = null;
};

// ----- Lançamento feito a partir da busca (a Quantidade avisa a busca, que continua aberta) -----

type AddedHandler = () => void;
let addedHandler: AddedHandler | null = null;
export const onFoodAdded = (handler: AddedHandler | null) => {
  addedHandler = handler;
};
export const deliverFoodAdded = () => addedHandler?.();

/** Câmera aberta para escolher um ingrediente: devolve o alimento lido em vez de lançar. */
type ScanHandler = (food: Food) => void;
let scanHandler: ScanHandler | null = null;
export const onFoodScanned = (handler: ScanHandler | null) => {
  scanHandler = handler;
};
/** true se alguém esperava o alimento (a câmera então só volta). */
export const deliverScannedFood = (food: Food) => {
  const h = scanHandler;
  scanHandler = null;
  h?.(food);
  return !!h;
};

/** Sem acentos e minúsculo, para filtrar listas. */
export const normalizeText = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Grupos recolhíveis dos resultados de busca: alimentos, receitas pelo nome e receitas pelos ingredientes. */
export type RecipeGroupId = "foods" | "name" | "ingredient";

/**
 * Separa as receitas de uma busca: primeiro as que têm o nome começando pelo que foi digitado,
 * depois as que têm no meio do nome (grupo "name"); por último as que só casam pelos ingredientes.
 */
export function rankRecipes<R extends { name: string; ingredients: { name: string }[] }>(recipes: R[], query: string, keepOrder = false): { byName: R[]; byIngredient: R[] } {
  // keepOrder: a lista já veio na ordem escolhida pelo usuário (não alfabética): os grupos só a mantêm.
  const q = normalizeText(query.trim());
  const terms = q ? q.split(/\s+/) : [];
  const byName: { r: R; rank: number }[] = [];
  const byIngredient: R[] = [];
  for (const r of recipes) {
    const name = normalizeText(r.name);
    if (terms.every((t) => name.includes(t))) byName.push({ r, rank: name.startsWith(q) || name.startsWith(terms[0] ?? "") ? 0 : 1 });
    else byIngredient.push(r);
  }
  const byText = (a: R, b: R) => a.name.localeCompare(b.name, "pt-BR");
  if (keepOrder) return { byName: byName.map((x) => x.r), byIngredient };
  return {
    byName: byName.sort((a, b) => a.rank - b.rank || byText(a.r, b.r)).map((x) => x.r),
    byIngredient: byIngredient.sort(byText),
  };
}

export const RECIPE_GROUP_TITLE: Record<RecipeGroupId, string> = { foods: "Alimentos", name: "Busca por nome da receita", ingredient: "Busca por ingredientes" };
