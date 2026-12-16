import { router } from "expo-router";
import { clearMealGoals, distributeMealGoals, fitMealGoalsToDaily, hasMealGoals, type MacroGoals, type MealSlot } from "@fit-happens/shared";

/** Sai da tela: volta, ou vai para o Diário se ela foi aberta direto (primeiro acesso). */
export function leaveScreen() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** Monta as refeições conforme o interruptor: divide a meta do dia, ajusta a soma ou tira as metas. */
export function mealSlotsFor(on: boolean, daily: MacroGoals, slots: MealSlot[]): MealSlot[] {
  if (!on) return hasMealGoals(slots) ? clearMealGoals(slots) : slots;
  return hasMealGoals(slots) ? fitMealGoalsToDaily(daily, slots) : distributeMealGoals(daily, slots);
}
