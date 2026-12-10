import type { Food } from "@fit-happens/shared";

/** Alimentos vistos na busca, para a tela de quantidade abrir sem nova chamada à API. */
const foods = new Map<string, Food>();

export const rememberFoods = (list: Food[]) => list.forEach((f) => foods.set(f._id, f));
export const cachedFood = (id: string) => foods.get(id);
