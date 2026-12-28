import { useCallback } from "react";
import type { DiaryEntry, FavoriteMeal, FavoriteMealItem } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { entryNutrients } from "@/format";
import { useUpdateSettings } from "@/settings";

/** Itens de uma refeição favorita a partir de lançamentos do Diário (adição rápida não entra: não tem origem). */
export function favoriteItemsFromEntries(entries: DiaryEntry[]): FavoriteMealItem[] {
  return entries
    .filter((e) => e.type === "food" || e.type === "recipe")
    .map((e) => {
      const rec = e.type === "recipe" ? e.snapshot.recipe : undefined;
      // Receita com a composição ajustada: guarda o prato (a parte do prato é grams × lançado ÷ peso total),
      // senão lançar de novo traria a receita padrão e mudaria as calorias.
      const plate =
        rec && (rec.customized || e.recipeStatus === "custom") && rec.totalWeightG > 0
          ? rec.ingredients.map((i) => ({ type: i.type, refId: i.refId, grams: Math.round(((i.grams * e.grams) / rec.totalWeightG) * 100) / 100 })).filter((i) => i.grams > 0)
          : [];
      return {
        type: e.type as "food" | "recipe",
        refId: e.refId,
        name: e.snapshot.name,
        grams: e.grams,
        ...(e.serving ? { serving: e.serving } : {}),
        kcal: Math.round(entryNutrients(e).kcal),
        ...(plate.length ? { ingredients: plate } : {}),
      };
    });
}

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

const newId = () => `fm${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Refeições favoritas (guardadas nas configurações): salvar, trocar e excluir. */
export function useFavoriteMeals() {
  const { user } = useAuth();
  const update = useUpdateSettings();
  const meals = user?.settings.favoriteMeals ?? [];
  /** Salva uma favorita nova; se já existe uma com o mesmo nome, ela é substituída. */
  const save = useCallback(
    async (name: string, items: FavoriteMealItem[]) => {
      const clean = name.trim();
      const current = user?.settings.favoriteMeals ?? [];
      const same = current.find((m) => m.name.toLowerCase() === clean.toLowerCase());
      const meal: FavoriteMeal = { id: same?.id ?? newId(), name: clean, items: items.slice(0, 50) };
      await update({ favoriteMeals: same ? current.map((m) => (m.id === same.id ? meal : m)) : [...current, meal] });
      return meal;
    },
    [user, update],
  );
  const replace = useCallback(
    (meal: FavoriteMeal) => update({ favoriteMeals: (user?.settings.favoriteMeals ?? []).map((m) => (m.id === meal.id ? meal : m)) }),
    [user, update],
  );
  const remove = useCallback((id: string) => update({ favoriteMeals: (user?.settings.favoriteMeals ?? []).filter((m) => m.id !== id) }), [user, update]);
  /** Desfazer a exclusão: devolve a favorita (no fim da lista, se a posição já não existe). */
  const restore = useCallback(
    (meal: FavoriteMeal, index: number) => {
      const cur = (user?.settings.favoriteMeals ?? []).filter((m) => m.id !== meal.id);
      cur.splice(Math.min(index, cur.length), 0, meal);
      return update({ favoriteMeals: cur });
    },
    [user, update],
  );
  return { meals, save, replace, remove, restore };
}
