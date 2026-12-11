import type { MealSlot, UserSettings } from "./types.ts";

/** Refeições criadas para todo usuário novo (ele pode renomear, reordenar e apagar). */
export const DEFAULT_MEAL_SLOTS: MealSlot[] = [
  { id: "cafe", name: "Café da manhã", order: 0 },
  { id: "almoco", name: "Almoço", order: 1 },
  { id: "lanche", name: "Lanche", order: 2 },
  { id: "jantar", name: "Jantar", order: 3 },
];

/** Configurações iniciais de um usuário novo. */
export function defaultUserSettings(): UserSettings {
  return {
    carbDisplay: "total",
    theme: "system",
    locale: "pt-BR",
    mealSlots: DEFAULT_MEAL_SLOTS.map((slot) => ({ ...slot })),
    goals: { daily: { kcal: 2000, carbs: 250, fat: 65, protein: 100 } },
  };
}
