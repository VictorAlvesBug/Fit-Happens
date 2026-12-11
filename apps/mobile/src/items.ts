import type { Food, Nutrients, ResolvedIngredient, ResolvedRecipe, Serving } from "@fit-happens/shared";
import { foodProteinScore } from "@fit-happens/shared";
import { fmt } from "./format";

/** Apoio às telas de Meus itens (alimentos e receitas). */

/** Os 15 nutrientes controlados (os 4 primeiros obrigatórios) + açúcar adicionado, para a lupa da ANVISA. */
export const NUTRIENT_FIELDS: { key: keyof Nutrients; label: string; short: string; unit: "kcal" | "g" | "mg"; main?: boolean }[] = [
  { key: "kcal", label: "Calorias", short: "kcal", unit: "kcal", main: true },
  { key: "carbsTotal", label: "Carboidratos", short: "Carbo (g)", unit: "g", main: true },
  { key: "fat", label: "Gorduras", short: "Gord. (g)", unit: "g", main: true },
  { key: "protein", label: "Proteínas", short: "Prot. (g)", unit: "g", main: true },
  { key: "fiber", label: "Fibra", short: "Fibra (g)", unit: "g" },
  { key: "sugars", label: "Açúcar", short: "Açúcar (g)", unit: "g" },
  { key: "addedSugars", label: "Açúcar adicionado", short: "Açúcar adic. (g)", unit: "g" },
  { key: "saturatedFat", label: "Gorduras saturadas", short: "Saturadas (g)", unit: "g" },
  { key: "monounsaturatedFat", label: "Gorduras monoinsaturadas", short: "Monoinsat. (g)", unit: "g" },
  { key: "polyunsaturatedFat", label: "Gorduras poli-insaturadas", short: "Poli-insat. (g)", unit: "g" },
  { key: "transFat", label: "Gorduras trans", short: "Trans (g)", unit: "g" },
  { key: "cholesterolMg", label: "Colesterol", short: "Colesterol (mg)", unit: "mg" },
  { key: "sodiumMg", label: "Sódio", short: "Sódio (mg)", unit: "mg" },
  { key: "potassiumMg", label: "Potássio", short: "Potássio (mg)", unit: "mg" },
  { key: "calciumMg", label: "Cálcio", short: "Cálcio (mg)", unit: "mg" },
  { key: "ironMg", label: "Ferro", short: "Ferro (mg)", unit: "mg" },
];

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

type PickHandler = (ingredient: ResolvedIngredient) => void;
let pickHandler: PickHandler | null = null;

/** Registra quem recebe o ingrediente escolhido na tela /pick-ingredient. */
export const onIngredientPicked = (handler: PickHandler) => {
  pickHandler = handler;
};
export const deliverPickedIngredient = (ingredient: ResolvedIngredient) => {
  pickHandler?.(ingredient);
  pickHandler = null;
};

/** Sem acentos e minúsculo, para filtrar listas. */
export const normalizeText = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
