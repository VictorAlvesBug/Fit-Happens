import type { ActivityLevel, BodyProfile, GoalType, MacroGoals, MealSlot } from "./types.ts";

/**
 * Regras de metas: sugestão do primeiro acesso, divisão das calorias entre
 * C, G e P e metas por refeição.
 */

/** kcal por grama (fatores de Atwater). */
export const KCAL_PER_G = { carbs: 4, fat: 9, protein: 4 } as const;

export type MacroKey = keyof typeof KCAL_PER_G;
export const MACRO_KEYS: readonly MacroKey[] = ["carbs", "fat", "protein"];

/** Fator de atividade aplicado à taxa metabólica basal. */
export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
};

/** Ajuste sobre o gasto diário: −20% para perder gordura, +10% para ganhar massa. */
export const GOAL_ADJUSTMENT: Record<GoalType, number> = { lose: -0.2, maintain: 0, gain: 0.1 };

/** Proteína sugerida por kg de peso corporal. */
export const PROTEIN_G_PER_KG = 2.2;
/** Parte das calorias sugerida para gorduras; o carboidrato completa o resto. */
export const FAT_SHARE = 0.25;

/** Taxa metabólica basal pela fórmula de Mifflin-St Jeor (kcal/dia). */
export function mifflinStJeor(p: Pick<BodyProfile, "sex" | "age" | "heightCm" | "weightKg">): number {
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "male" ? 5 : -161);
}

/**
 * Meta sugerida no primeiro acesso:
 * kcal = Mifflin-St Jeor × fator de atividade × (1 + ajuste do objetivo), arredondada a 10 kcal;
 * proteína = 2,2 g/kg; gorduras = 25% das kcal; carboidratos = o que sobra (nunca negativo).
 */
export function suggestGoals(p: BodyProfile): MacroGoals {
  const kcal = Math.round((mifflinStJeor(p) * ACTIVITY_FACTORS[p.activity] * (1 + GOAL_ADJUSTMENT[p.goal])) / 10) * 10;
  const protein = Math.round(PROTEIN_G_PER_KG * p.weightKg);
  const fat = Math.round((kcal * FAT_SHARE) / KCAL_PER_G.fat);
  const carbs = Math.max(0, Math.round((kcal - protein * KCAL_PER_G.protein - fat * KCAL_PER_G.fat) / KCAL_PER_G.carbs));
  return { kcal, carbs, fat, protein };
}

/** Calorias que os macros somam (pode diferir um pouco da meta de kcal). */
export function macroKcal(g: Pick<MacroGoals, MacroKey>): number {
  return g.carbs * KCAL_PER_G.carbs + g.fat * KCAL_PER_G.fat + g.protein * KCAL_PER_G.protein;
}

/** Porcentagens inteiras das calorias de cada macro, somando sempre 100. */
export function macroPercents(g: Pick<MacroGoals, MacroKey>): Record<MacroKey, number> {
  const total = macroKcal(g);
  if (total <= 0) return { carbs: 0, fat: 0, protein: 0 };
  const [carbs, fat, protein] = splitInteger(
    100,
    MACRO_KEYS.map((k) => g[k] * KCAL_PER_G[k]),
  ) as [number, number, number];
  return { carbs, fat, protein };
}

/** Muda as calorias mantendo as porcentagens de C, G e P. */
export function scaleGoals(g: MacroGoals, kcal: number): MacroGoals {
  if (g.kcal <= 0) return { kcal, carbs: 0, fat: 0, protein: 0 };
  const f = kcal / g.kcal;
  return { kcal, carbs: g.carbs * f, fat: g.fat * f, protein: g.protein * f };
}

export function roundGoals(g: MacroGoals): MacroGoals {
  return { kcal: Math.round(g.kcal), carbs: Math.round(g.carbs), fat: Math.round(g.fat), protein: Math.round(g.protein) };
}

/**
 * Divide um total inteiro em partes inteiras proporcionais aos pesos (maiores
 * restos primeiro), de modo que a soma seja exatamente o total.
 */
export function splitInteger(total: number, weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const t = Math.round(total);
  const sum = weights.reduce((a, b) => a + Math.max(0, b), 0);
  const w = sum > 0 ? weights.map((x) => Math.max(0, x) / sum) : weights.map(() => 1 / n);
  const raw = w.map((x) => x * t);
  const out = raw.map(Math.floor);
  let rest = t - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rest > 0; k = (k + 1) % n, rest--) out[order[k]![1]]! += 1;
  return out;
}

/** true se as refeições têm metas (a regra é "todas ou nenhuma"). */
export function hasMealGoals(slots: MealSlot[]): boolean {
  return slots.length > 0 && slots.every((s) => s.goals?.kcal != null);
}

/** Soma das metas das refeições (campos ausentes contam 0). */
export function sumMealGoals(slots: MealSlot[]): MacroGoals {
  const out: MacroGoals = { kcal: 0, carbs: 0, fat: 0, protein: 0 };
  for (const s of slots) {
    out.kcal += s.goals?.kcal ?? 0;
    out.carbs += s.goals?.carbs ?? 0;
    out.fat += s.goals?.fat ?? 0;
    out.protein += s.goals?.protein ?? 0;
  }
  return out;
}

/** Peso padrão de cada refeição na divisão automática (as demais recebem 1). */
const DEFAULT_MEAL_WEIGHTS: Record<string, number> = { cafe: 20, almoco: 35, lanche: 15, jantar: 30 };

/** Pesos para dividir a meta do dia: os padrões para as refeições originais, partes iguais para as outras. */
export function defaultMealWeights(slots: MealSlot[]): number[] {
  const known = slots.every((s) => s.id in DEFAULT_MEAL_WEIGHTS);
  return slots.map((s) => (known ? DEFAULT_MEAL_WEIGHTS[s.id]! : 1));
}

const sortSlots = (slots: MealSlot[]) => [...slots].sort((a, b) => a.order - b.order);

/**
 * Divide a meta do dia entre as refeições, cada uma com a mesma divisão de
 * C, G e P do dia. A soma de cada campo fecha exatamente com a meta do dia.
 */
export function distributeMealGoals(daily: MacroGoals, slots: MealSlot[], weights = defaultMealWeights(slots)): MealSlot[] {
  const parts = {
    kcal: splitInteger(daily.kcal, weights),
    carbs: splitInteger(daily.carbs, weights),
    fat: splitInteger(daily.fat, weights),
    protein: splitInteger(daily.protein, weights),
  };
  return slots.map((s, i) => ({
    ...s,
    goals: { kcal: parts.kcal[i]!, carbs: parts.carbs[i]!, fat: parts.fat[i]!, protein: parts.protein[i]! },
  }));
}

/**
 * Ajusta as metas das refeições para somarem a meta do dia, mantendo a
 * proporção entre elas em cada campo (usado quando a meta do dia muda).
 */
export function fitMealGoalsToDaily(daily: MacroGoals, slots: MealSlot[]): MealSlot[] {
  const kcalWeights = slots.map((s) => s.goals?.kcal ?? 0);
  const field = (k: keyof MacroGoals) => {
    const w = slots.map((s) => s.goals?.[k] ?? 0);
    return splitInteger(daily[k], w.some((x) => x > 0) ? w : kcalWeights);
  };
  const parts = { kcal: field("kcal"), carbs: field("carbs"), fat: field("fat"), protein: field("protein") };
  return slots.map((s, i) => ({
    ...s,
    goals: { kcal: parts.kcal[i]!, carbs: parts.carbs[i]!, fat: parts.fat[i]!, protein: parts.protein[i]! },
  }));
}

/**
 * Faz a última refeição (pela ordem) absorver a diferença entre a soma das
 * refeições e a meta do dia. Campos que ficariam negativos param em 0.
 */
export function adjustLastMeal(daily: MacroGoals, slots: MealSlot[]): MealSlot[] {
  if (!slots.length) return slots;
  const last = sortSlots(slots).at(-1)!;
  const others = sumMealGoals(slots.filter((s) => s.id !== last.id));
  const goals: MacroGoals = {
    kcal: Math.max(0, Math.round(daily.kcal - others.kcal)),
    carbs: Math.max(0, Math.round(daily.carbs - others.carbs)),
    fat: Math.max(0, Math.round(daily.fat - others.fat)),
    protein: Math.max(0, Math.round(daily.protein - others.protein)),
  };
  return slots.map((s) => (s.id === last.id ? { ...s, goals } : s));
}

/** Remove as metas de todas as refeições. */
export function clearMealGoals(slots: MealSlot[]): MealSlot[] {
  return slots.map(({ goals: _goals, ...s }) => s);
}
