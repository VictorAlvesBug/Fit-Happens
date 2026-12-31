import type {
  CarbDisplay,
  GoalsConfig,
  MacroGoals,
  Nutrients,
  QuickMacros,
  UserSettings,
  Weekday,
} from "./types.ts";

/** Campos numéricos opcionais de Nutrients que podem ser somados/escalados. */
const OPTIONAL_KEYS = [
  "sugars",
  "addedSugars",
  "saturatedFat",
  "transFat",
  "monounsaturatedFat",
  "polyunsaturatedFat",
  "cholesterolMg",
  "sodiumMg",
  "potassiumMg",
  "calciumMg",
  "ironMg",
  "vitaminAMcg",
  "vitaminCMg",
  "vitaminDMcg",
] as const satisfies readonly (keyof Nutrients)[];

export const ZERO_NUTRIENTS: Nutrients = {
  kcal: 0,
  carbsTotal: 0,
  fiber: 0,
  fat: 0,
  protein: 0,
};

const round = (value: number, decimals = 1) => {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
};

const scaleNullable = (value: number | null | undefined, factor: number) =>
  value == null ? value : value * factor;

/** Escala nutrientes por 100 g para a quantidade em gramas. */
export function scaleNutrients(per100g: Nutrients, grams: number): Nutrients {
  const factor = grams / 100;
  const result: Nutrients = {
    kcal: per100g.kcal * factor,
    carbsTotal: per100g.carbsTotal * factor,
    fiber: scaleNullable(per100g.fiber, factor) ?? null,
    fat: per100g.fat * factor,
    protein: per100g.protein * factor,
  };
  for (const key of OPTIONAL_KEYS) {
    if (key in per100g) result[key] = scaleNullable(per100g[key], factor);
  }
  return result;
}

/**
 * Soma nutrientes. Para campos opcionais, null + número = número (o desconhecido
 * não "contamina" o total), mas o resultado só é null se todos forem null.
 */
export function sumNutrients(items: Nutrients[]): Nutrients {
  const total: Nutrients = { ...ZERO_NUTRIENTS, fiber: null };
  for (const n of items) {
    total.kcal += n.kcal;
    total.carbsTotal += n.carbsTotal;
    total.fat += n.fat;
    total.protein += n.protein;
    if (n.fiber != null) total.fiber = (total.fiber ?? 0) + n.fiber;
    for (const key of OPTIONAL_KEYS) {
      const v = n[key];
      if (v != null) total[key] = (total[key] ?? 0) + v;
    }
  }
  return total;
}

/**
 * Carboidrato a exibir conforme a preferência do usuário.
 * Em modo "net" com fibra desconhecida, devolve o total e marca `fiberUnknown`
 * para a interface sinalizar.
 */
export function displayCarbs(
  n: Pick<Nutrients, "carbsTotal" | "fiber">,
  mode: CarbDisplay,
): { value: number; fiberUnknown: boolean } {
  if (mode === "total") return { value: n.carbsTotal, fiberUnknown: false };
  if (n.fiber == null) return { value: n.carbsTotal, fiberUnknown: true };
  return { value: Math.max(0, n.carbsTotal - n.fiber), fiberUnknown: false };
}

/**
 * Calorias estimadas pelos macros (fatores de Atwater; fibra a 2 kcal/g).
 * Usado para alertar cadastros incoerentes, não para substituir o valor oficial.
 */
export function estimateKcal(n: Nutrients): number {
  const fiber = n.fiber ?? 0;
  return 4 * n.protein + 9 * n.fat + 4 * (n.carbsTotal - fiber) + 2 * fiber;
}

/** Nome padrão do lançamento de adição rápida sem descrição. */
export const QUICK_ADD_NAME = "Adição rápida";

/** Calorias de uma adição rápida: 4 kcal/g carboidratos e proteínas, 9 gorduras, 7 álcool. */
export function quickKcal(m: QuickMacros): number {
  return round(4 * m.carbs + 9 * m.fat + 4 * m.protein + 7 * m.alcohol, 1);
}

/** Nutrientes (totais) de uma adição rápida. */
export function quickNutrients(m: QuickMacros): Nutrients {
  return { kcal: quickKcal(m), carbsTotal: m.carbs, fiber: null, fat: m.fat, protein: m.protein };
}

/** true se as calorias divergem dos macros além da tolerância (padrão 15%). */
export function kcalLooksInconsistent(n: Nutrients, tolerance = 0.15): boolean {
  if (n.kcal <= 0) return estimateKcal(n) > 5;
  return Math.abs(estimateKcal(n) - n.kcal) / n.kcal > tolerance;
}

/** Meta do dia: a do dia da semana, se houver, senão a padrão. */
export function goalsForDate(goals: GoalsConfig, date: string): MacroGoals {
  const weekday = new Date(`${date}T12:00:00`).getDay() as Weekday;
  return goals.byWeekday?.[weekday] ?? goals.daily;
}

/** Metas (do dia e por refeição) que valiam em uma data. */
export interface GoalsAt {
  goals: GoalsConfig;
  /** id da refeição → meta; ausente quando não havia meta por refeição. */
  mealGoals: Record<string, Partial<MacroGoals>>;
  /** Ids das refeições na ordem que valia; ausente quando vale a ordem atual. */
  mealOrder?: string[];
}

/** Ids das refeições na ordem do campo `order`. */
export const mealOrderOf = (slots: { id: string; order: number }[]): string[] =>
  [...slots].sort((a, b) => a.order - b.order).map((s) => s.id);

/**
 * Refeições na ordem que valia em um dia. Refeições que não estão na ordem
 * guardada (criadas depois) vão para o fim, na ordem atual.
 */
export function sortMealsByOrder<T extends { id: string; order: number }>(slots: T[], order?: string[]): T[] {
  const current = [...slots].sort((a, b) => a.order - b.order);
  if (!order?.length) return current;
  const rank = new Map(order.map((id, i) => [id, i]));
  return current
    .map((s, i) => ({ s, i }))
    .sort((a, b) => (rank.get(a.s.id) ?? order.length + a.i) - (rank.get(b.s.id) ?? order.length + b.i))
    .map((x) => x.s);
}

/**
 * Metas que valiam em `date`: as atuais, se já valiam; senão o bloco do
 * histórico que cobre o dia (dias anteriores ao primeiro bloco usam o primeiro).
 */
export function goalsAt(
  settings: Pick<UserSettings, "goals" | "mealSlots" | "goalHistory" | "goalsSince">,
  date: string,
): GoalsAt {
  const current = (): GoalsAt => ({
    goals: settings.goals,
    mealGoals: Object.fromEntries(settings.mealSlots.filter((s) => s.goals).map((s) => [s.id, s.goals!])),
  });
  const history = settings.goalHistory ?? [];
  if (!history.length || (settings.goalsSince != null && date >= settings.goalsSince)) return current();
  const block = history.find((b) => date >= b.from && date <= b.to) ?? (date < history[0]!.from ? history[0] : undefined);
  return block ? { goals: block.goals, mealGoals: block.mealGoals ?? {}, ...(block.mealOrder ? { mealOrder: block.mealOrder } : {}) } : current();
}

/** Quanto resta (positivo) ou excedeu (negativo) de cada meta. */
export function remaining(
  goals: Partial<MacroGoals>,
  consumed: Nutrients,
  mode: CarbDisplay,
): Partial<MacroGoals> {
  const carbs = displayCarbs(consumed, mode).value;
  const out: Partial<MacroGoals> = {};
  if (goals.kcal != null) out.kcal = round(goals.kcal - consumed.kcal, 0);
  if (goals.carbs != null) out.carbs = round(goals.carbs - carbs);
  if (goals.fat != null) out.fat = round(goals.fat - consumed.fat);
  if (goals.protein != null) out.protein = round(goals.protein - consumed.protein);
  return out;
}
