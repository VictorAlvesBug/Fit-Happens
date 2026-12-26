import type { MacroGoals, Nutrients } from "./types.ts";

/**
 * Nutrientes mostrados em "Nutrientes do dia" e no Progresso, com a regra de
 * "dado parcial": um total é parcial quando algum item não informa o nutriente
 * (null ou ausente, como em lançamentos antigos feitos antes da TACO completa).
 */

/** Na ordem das tabelas nutricionais brasileiras (RDC 429/2020). */
export const REPORT_NUTRIENTS = [
  "kcal",
  "carbsTotal",
  "sugars",
  "addedSugars",
  "protein",
  "fat",
  "saturatedFat",
  "transFat",
  "monounsaturatedFat",
  "polyunsaturatedFat",
  "cholesterolMg",
  "fiber",
  "sodiumMg",
  "potassiumMg",
  "calciumMg",
  "ironMg",
] as const satisfies readonly (keyof Nutrients)[];

export type ReportNutrient = (typeof REPORT_NUTRIENTS)[number];

/**
 * Os 12 micronutrientes controlados, sempre nesta ordem (a das tabelas nutricionais): cadastro, painel
 * ampliado, Nutrientes do dia e Progresso. Os 4 primeiros itens do relatório (calorias e macros) ficam de fora.
 */
export const MICRO_NUTRIENTS: readonly ReportNutrient[] = REPORT_NUTRIENTS.filter((k) => k !== "kcal" && k !== "carbsTotal" && k !== "fat" && k !== "protein");

/** Nutrientes mostrados recuados, sob o total (os tipos de gordura sob Gorduras). */
export const SUB_NUTRIENTS: readonly ReportNutrient[] = ["addedSugars", "saturatedFat", "transFat", "monounsaturatedFat", "polyunsaturatedFat"];

/** Nome, unidade e casas decimais de cada nutriente, para a interface. */
export const NUTRIENT_INFO: Record<ReportNutrient, { name: string; short: string; unit: "kcal" | "g" | "mg"; decimals: number }> = {
  kcal: { name: "Calorias", short: "Calorias", unit: "kcal", decimals: 0 },
  carbsTotal: { name: "Carboidratos", short: "Carboidratos", unit: "g", decimals: 0 },
  fat: { name: "Gorduras", short: "Gorduras", unit: "g", decimals: 0 },
  protein: { name: "Proteínas", short: "Proteínas", unit: "g", decimals: 0 },
  fiber: { name: "Fibra alimentar", short: "Fibra", unit: "g", decimals: 1 },
  sugars: { name: "Açúcares totais", short: "Açúcares", unit: "g", decimals: 1 },
  addedSugars: { name: "Açúcares adicionados", short: "Açúc. adicionados", unit: "g", decimals: 1 },
  saturatedFat: { name: "Gorduras saturadas", short: "Gord. saturadas", unit: "g", decimals: 1 },
  monounsaturatedFat: { name: "Gorduras monoinsaturadas", short: "Gord. monoinsat.", unit: "g", decimals: 1 },
  polyunsaturatedFat: { name: "Gorduras poli-insaturadas", short: "Gord. poli-insat.", unit: "g", decimals: 1 },
  transFat: { name: "Gorduras trans", short: "Gord. trans", unit: "g", decimals: 1 },
  cholesterolMg: { name: "Colesterol", short: "Colesterol", unit: "mg", decimals: 0 },
  sodiumMg: { name: "Sódio", short: "Sódio", unit: "mg", decimals: 0 },
  potassiumMg: { name: "Potássio", short: "Potássio", unit: "mg", decimals: 0 },
  calciumMg: { name: "Cálcio", short: "Cálcio", unit: "mg", decimals: 0 },
  ironMg: { name: "Ferro", short: "Ferro", unit: "mg", decimals: 1 },
};

export type NutrientValues = Record<ReportNutrient, number | null>;

/** Total de um conjunto de itens: valores somados e quais nutrientes estão incompletos. */
export interface NutrientTotals {
  /** Soma do que foi informado; null quando nenhum item informa o nutriente. */
  values: NutrientValues;
  /** Nutrientes que algum item não informa (o total pode ser maior). */
  partial: ReportNutrient[];
}

export const emptyValues = (fill: number | null = 0): NutrientValues =>
  Object.fromEntries(REPORT_NUTRIENTS.map((k) => [k, fill])) as NutrientValues;

/** Soma os nutrientes de itens (gramas + nutrientes por 100 g), marcando os parciais. */
export function totalNutrients(items: { grams: number; per100g: Partial<Nutrients> }[]): NutrientTotals {
  const values = emptyValues(items.length ? null : 0);
  const partial = new Set<ReportNutrient>();
  for (const { grams, per100g } of items) {
    for (const key of REPORT_NUTRIENTS) {
      const v = per100g[key];
      if (v == null || !Number.isFinite(v)) {
        partial.add(key);
        continue;
      }
      values[key] = (values[key] ?? 0) + (v * grams) / 100;
    }
  }
  return { values, partial: REPORT_NUTRIENTS.filter((k) => partial.has(k)) };
}

/**
 * Metas de referência gerais para adultos (não são prescrição):
 * - "max": o ideal é não passar; "min": o ideal é atingir ou passar.
 * - Gordura saturada: menos de 10% das calorias da meta do dia.
 */
export type ReferenceKind = "max" | "min";
export interface MicroReference {
  key: ReportNutrient;
  kind: ReferenceKind;
  goal: (kcalGoal: number) => number;
}

export const MICRO_REFERENCES: MicroReference[] = [
  { key: "fiber", kind: "min", goal: () => 25 },
  { key: "sugars", kind: "max", goal: () => 50 },
  { key: "saturatedFat", kind: "max", goal: (kcal) => (kcal * 0.1) / 9 },
  { key: "transFat", kind: "max", goal: () => 2 },
  { key: "cholesterolMg", kind: "max", goal: () => 300 },
  { key: "sodiumMg", kind: "max", goal: () => 2000 },
  { key: "potassiumMg", kind: "min", goal: () => 3500 },
  { key: "calciumMg", kind: "min", goal: () => 1000 },
  { key: "ironMg", kind: "min", goal: () => 14 },
];

export const MICRO_REFERENCE_NOTE =
  "Metas de referência gerais para adultos (sódio até 2.000 mg, fibra 25 g, potássio 3.500 mg, cálcio 1.000 mg, ferro 14 mg, saturada abaixo de 10% das calorias, colesterol até 300 mg, açúcar até 50 g, trans até 2 g). Não substituem orientação profissional.";

/** Meta do nutriente para um dia: macros vêm da meta do usuário; micros, das referências. */
export function nutrientGoal(key: ReportNutrient, goals: MacroGoals): { goal: number; kind: ReferenceKind | "macro" } | null {
  if (key === "kcal") return { goal: goals.kcal, kind: "macro" };
  if (key === "carbsTotal") return { goal: goals.carbs, kind: "macro" };
  if (key === "fat") return { goal: goals.fat, kind: "macro" };
  if (key === "protein") return { goal: goals.protein, kind: "macro" };
  const ref = MICRO_REFERENCES.find((r) => r.key === key);
  return ref ? { goal: ref.goal(goals.kcal), kind: ref.kind } : null;
}

/** true quando o valor está fora da referência (passou do máximo ou ficou abaixo do mínimo). */
export function outOfReference(value: number, goal: number, kind: ReferenceKind): boolean {
  return kind === "max" ? value > goal : value < goal;
}

// ---------- Progresso (GET /api/progress) ----------

export type ProgressGroup = "day" | "week" | "month";

/** Uma linha do Progresso: um dia, ou a média de uma semana/mês. */
export interface ProgressRow {
  /** Primeiro e último dia da linha (iguais quando é um dia). */
  start: string;
  end: string;
  /** Dias com pelo menos um lançamento (só eles entram na média). */
  daysLogged: number;
  /** Dias do intervalo da linha. */
  daysTotal: number;
  /** Média por dia com lançamento (null quando nenhum dia informa o nutriente). */
  avg: NutrientValues;
  /** Nutrientes com dado parcial em algum dia da linha. */
  partial: ReportNutrient[];
  /** Meta média dos dias com lançamento (ou de todos os dias, se nenhum tiver). */
  goals: MacroGoals;
}

export interface ProgressResponse {
  from: string;
  to: string;
  group: ProgressGroup;
  /** Data do primeiro lançamento do usuário (null se não houver nenhum). */
  firstDate: string | null;
  /** Média do período inteiro. */
  summary: ProgressRow;
  rows: ProgressRow[];
}

/** "Quem mais contribuiu" com um nutriente no período (alimentos e ingredientes de receitas lançadas). */
export interface ContributorsResponse {
  nutrient: ReportNutrient;
  from: string;
  to: string;
  /** Soma do nutriente no período (o que tem valor conhecido). */
  total: number;
  items: { name: string; value: number; /** fração do total, de 0 a 1 */ share: number }[];
}
