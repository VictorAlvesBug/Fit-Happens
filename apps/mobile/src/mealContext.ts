import { useEffect } from "react";
import { goalsAt, sumNutrients, type MacroGoals, type Nutrients } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { useDiary } from "@/diary";
import { entryNutrients } from "@/format";

/**
 * O que a refeição já tem no dia (sem o lançamento que está sendo editado) e a meta dela:
 * base do "Almoço fica 642 / 700" nos painéis de quantidade.
 */
export function useMealContext(date: string, mealId: string, excludeEntryId?: string): { name: string; others: Nutrients; goal?: Partial<MacroGoals> } | undefined {
  const { user } = useAuth();
  const { entriesByDate, load } = useDiary();
  useEffect(() => {
    void load(date);
  }, [date, load]);
  const slot = user?.settings.mealSlots.find((m) => m.id === mealId);
  const entries = entriesByDate[date];
  if (!slot || !entries || !user) return undefined;
  const others = sumNutrients(entries.filter((e) => e.mealSlotId === mealId && e._id !== excludeEntryId).map(entryNutrients));
  return { name: slot.name, others, goal: goalsAt(user.settings, date).mealGoals[mealId] };
}
