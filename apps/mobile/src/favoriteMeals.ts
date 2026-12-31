import { useCallback } from "react";
import type { DiaryEntry, FavoriteMeal, FavoriteMealItem } from "@fit-happens/shared";
import { ApiError } from "@/api";
import { useAuth } from "@/auth";
import { entryNutrients } from "@/format";
import { findSameName, withoutNewFields } from "@/favoriteMealsLogic";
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
        carbs: Math.round(entryNutrients(e).carbsTotal * 10) / 10,
        fat: Math.round(entryNutrients(e).fat * 10) / 10,
        protein: Math.round(entryNutrients(e).protein * 10) / 10,
        ...(plate.length ? { ingredients: plate } : {}),
      };
    });
}

export { appliesTo, favoriteMealKcal, favoriteMealLine, favoriteMealTotals, findSameName, scaledItem, sortForMeal } from "@/favoriteMealsLogic";

const newId = () => `fm${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Refeições favoritas (guardadas nas configurações): salvar, trocar e excluir. */
export function useFavoriteMeals() {
  const { user } = useAuth();
  const updateRaw = useUpdateSettings();
  // Uma API que ainda não conhece mealIds/macros recusa a lista (400): tenta de novo sem esses campos (a favorita
  // continua funcionando, só sem as refeições aplicáveis e os macros), até a API nova ser publicada.
  const update = useCallback(
    async (patch: { favoriteMeals: FavoriteMeal[] }) => {
      try {
        return await updateRaw(patch);
      } catch (e) {
        if (e instanceof ApiError && e.status === 400) return updateRaw({ favoriteMeals: patch.favoriteMeals.map(withoutNewFields) });
        throw e;
      }
    },
    [updateRaw],
  );
  const meals = user?.settings.favoriteMeals ?? [];
  /** Salva uma favorita nova; se já existe uma com o mesmo nome, ela é substituída. */
  const save = useCallback(
    async (name: string, items: FavoriteMealItem[], mealIds?: string[]) => {
      const clean = name.trim();
      const current = user?.settings.favoriteMeals ?? [];
      const same = findSameName(current, clean);
      const meal: FavoriteMeal = { id: same?.id ?? newId(), name: clean, items: items.slice(0, 50), ...(mealIds?.length ? { mealIds } : {}) };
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
