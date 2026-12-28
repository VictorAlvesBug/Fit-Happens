import type { FavoriteMeal, FavoriteMealItem } from "@fit-happens/shared";

/** Quantidade de um item da favorita escalada para `qty` (na unidade da porção, se houver, ou em gramas). */
export function scaledItem(item: FavoriteMealItem, qty: number): FavoriteMealItem {
  const base = item.serving ? item.serving.quantity : item.grams;
  const f = base > 0 ? qty / base : 1;
  return {
    ...item,
    grams: Math.round(item.grams * f * 10) / 10,
    ...(item.serving ? { serving: { ...item.serving, quantity: qty } } : {}),
    kcal: Math.round(item.kcal * f),
    ...(item.ingredients ? { ingredients: item.ingredients.map((i) => ({ ...i, grams: Math.round(i.grams * f * 100) / 100 })) } : {}),
  };
}

export const favoriteMealKcal = (m: Pick<FavoriteMeal, "items">) => m.items.reduce((t, i) => t + i.kcal, 0);

/** A favorita que já tem esse nome (sem diferenciar maiúsculas), ignorando `exceptId`. */
export function findSameName(meals: FavoriteMeal[], name: string, exceptId?: string): FavoriteMeal | undefined {
  const clean = name.trim().toLowerCase();
  if (!clean) return undefined;
  return meals.find((m) => m.id !== exceptId && m.name.trim().toLowerCase() === clean);
}
