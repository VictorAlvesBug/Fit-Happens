import { scaleNutrients, sumNutrients, type Nutrients } from "@fit-happens/shared";

/**
 * Gramas digitadas para um ingrediente do prato. Campo em branco (ou 0) = ingrediente fora do
 * prato (0 g); texto que não é número ou número negativo = `null` (inválido).
 */
export function plateAmount(text: string): number | null {
  const t = text.trim();
  if (t === "") return 0;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Todos os campos são válidos (em branco vale 0) e pelo menos um ingrediente entra no prato. */
export function plateIsValid(texts: string[]): boolean {
  const amounts = texts.map(plateAmount);
  return amounts.length > 0 && amounts.every((g) => g != null) && amounts.some((g) => (g ?? 0) > 0);
}

/** Nutrientes por 100 g do prato pronto, a partir dos ingredientes e do peso do prato. */
export function plateNutrientsPer100g(items: { per100g: Nutrients; text: string }[], plateWeight: number): Nutrients | null {
  if (plateWeight <= 0) return null;
  const total = sumNutrients(items.map((i) => scaleNutrients(i.per100g, plateAmount(i.text) ?? 0)));
  // scaleNutrients(n, g) multiplica por g/100: o fator para "por 100 g" é (100 × 100) ÷ peso.
  return scaleNutrients(total, (100 * 100) / plateWeight);
}

interface PlateLike {
  type: "food" | "recipe";
  refId: string;
  name: string;
  per100g: Nutrients;
  text: string;
  off?: boolean;
}

/**
 * Compara o prato de um lançamento com a receita salva: os ingredientes da receita vêm primeiro
 * (os que não estão no prato, desmarcados, para poder marcar de novo) e o que não é da receita vem
 * depois, como extra. `scale` converte gramas da receita em gramas do prato.
 */
export function plateAgainstRecipe<T extends PlateLike>(
  items: T[],
  recipe: { type: "food" | "recipe"; refId: string; name: string; per100g: Nutrients; grams: number }[],
  scale: number,
  format: (grams: number) => string,
): { items: T[]; baseCount: number } {
  const k = (i: { type: string; refId: string }) => `${i.type}:${i.refId}`;
  const inPlate = new Map(items.map((i) => [k(i), i]));
  const inRecipe = new Set(recipe.map(k));
  const base = recipe.map(
    (r) => inPlate.get(k(r)) ?? ({ type: r.type, refId: r.refId, name: r.name, per100g: r.per100g, text: format(Math.round(r.grams * scale * 10) / 10), off: true } as T),
  );
  const extras = items.filter((i) => !inRecipe.has(k(i)));
  return { items: [...base, ...extras], baseCount: base.length };
}
