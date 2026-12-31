import type { FavoriteMeal, FavoriteMealItem } from "@fit-happens/shared";

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Quantidade de um item da favorita escalada para `qty` (na unidade da porção, se houver, ou em gramas). */
export function scaledItem(item: FavoriteMealItem, qty: number): FavoriteMealItem {
  const base = item.serving ? item.serving.quantity : item.grams;
  const f = base > 0 ? qty / base : 1;
  return {
    ...item,
    grams: Math.round(item.grams * f * 10) / 10,
    ...(item.serving ? { serving: { ...item.serving, quantity: qty } } : {}),
    kcal: Math.round(item.kcal * f),
    ...(item.carbs !== undefined ? { carbs: r1(item.carbs * f) } : {}),
    ...(item.fat !== undefined ? { fat: r1(item.fat * f) } : {}),
    ...(item.protein !== undefined ? { protein: r1(item.protein * f) } : {}),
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

/** Soma de kcal e macros; `macros` é false se algum item foi salvo antes de os macros existirem (favorita antiga). */
export function favoriteMealTotals(m: Pick<FavoriteMeal, "items">) {
  const macros = m.items.every((i) => i.carbs !== undefined && i.fat !== undefined && i.protein !== undefined);
  const sum = (k: "carbs" | "fat" | "protein") => r1(m.items.reduce((t, i) => t + (i[k] ?? 0), 0));
  return { kcal: favoriteMealKcal(m), carbs: sum("carbs"), fat: sum("fat"), protein: sum("protein"), macros };
}

/** "300 kcal · C 30 g · G 9 g · P 25 g" (só as calorias sem macros salvos ou com macros desligados), separados por ponto. */
export function favoriteMealLine(m: Pick<FavoriteMeal, "items">, showMacros: boolean, fmt: (n: number, d?: number) => string): string {
  const t = favoriteMealTotals(m);
  const kcal = `${fmt(t.kcal, 0)} kcal`;
  return showMacros && t.macros ? `${kcal} · C ${fmt(t.carbs)} g · G ${fmt(t.fat)} g · P ${fmt(t.protein)} g` : kcal;
}

/** A favorita serve para essa refeição? Sem refeições marcadas, serve para todas. */
export const appliesTo = (m: Pick<FavoriteMeal, "mealIds">, mealId: string | null) => !m.mealIds?.length || mealId === null || m.mealIds.includes(mealId);

/** Favoritas na ordem de exibição: as da refeição primeiro, depois as demais (ou só as da refeição, se `onlyApplicable`). */
export function sortForMeal<T extends Pick<FavoriteMeal, "mealIds">>(meals: T[], mealId: string | null): T[] {
  if (!mealId) return meals;
  const marked = meals.filter((m) => m.mealIds?.includes(mealId));
  const free = meals.filter((m) => !m.mealIds?.length);
  const other = meals.filter((m) => m.mealIds?.length && !m.mealIds.includes(mealId));
  return [...marked, ...free, ...other];
}

/** Para uma API antiga (que ainda não conhece os campos novos): a favorita sem mealIds e sem macros. */
export function withoutNewFields(m: FavoriteMeal): FavoriteMeal {
  const { mealIds: _ids, ...rest } = m;
  return { ...rest, items: m.items.map(({ carbs: _c, fat: _f, protein: _p, ...i }) => i) };
}

/** Id da primeira refeição vazia do dia (na ordem em que aparecem); só ela mostra as sugestões de favoritas. */
export function firstEmptyMealId(mealIds: string[], filledMealIds: Iterable<string>): string | null {
  const filled = new Set(filledMealIds);
  return mealIds.find((id) => !filled.has(id)) ?? null;
}
