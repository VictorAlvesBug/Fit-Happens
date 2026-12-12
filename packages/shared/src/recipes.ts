import { scaleNutrients, sumNutrients, ZERO_NUTRIENTS } from "./nutrition.ts";
import type { Nutrients } from "./types.ts";

export interface RecipeTotals {
  /** Soma dos ingredientes (crus). */
  totalRawG: number;
  /** Peso pronto usado no cálculo: o informado ou, sem ele, a soma dos ingredientes. */
  totalWeightG: number;
  /** Peso de 1 porção. */
  servingGrams: number;
  /** Nutrientes da receita inteira. */
  total: Nutrients;
  /** Nutrientes por 100 g da receita pronta (soma dos ingredientes ÷ peso pronto). */
  per100g: Nutrients;
}

/** Totais de uma receita a partir dos ingredientes (cada um com nutrientes por 100 g). */
export function recipeTotals(
  ingredients: { grams: number; per100g: Nutrients }[],
  servings: number,
  cookedWeightG?: number | null,
): RecipeTotals {
  const totalRawG = ingredients.reduce((sum, i) => sum + i.grams, 0);
  const total = sumNutrients(ingredients.map((i) => scaleNutrients(i.per100g, i.grams)));
  const totalWeightG = cookedWeightG && cookedWeightG > 0 ? cookedWeightG : totalRawG;
  const per100g = totalWeightG > 0 ? scaleNutrients(total, (100 * 100) / totalWeightG) : { ...ZERO_NUTRIENTS };
  const servingGrams = servings > 0 ? totalWeightG / servings : totalWeightG;
  return { totalRawG, totalWeightG, servingGrams, total, per100g };
}

/**
 * Detecta ciclo em receitas aninhadas: true se `recipeId` passaria a conter a si
 * mesma (direta ou indiretamente) com os ingredientes `ingredients`.
 * `children(id)` devolve os ids das receitas que a receita `id` usa hoje.
 */
export function wouldCreateCycle(
  recipeId: string,
  ingredients: { type: string; refId: string }[],
  children: (id: string) => string[],
): boolean {
  const seen = new Set<string>();
  const stack = ingredients.filter((i) => i.type === "recipe").map((i) => i.refId);
  while (stack.length) {
    const id = stack.pop()!;
    if (id === recipeId) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...children(id));
  }
  return false;
}
