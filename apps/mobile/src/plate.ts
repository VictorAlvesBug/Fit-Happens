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
