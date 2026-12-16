import type {
  CarbSpeed,
  FatQuality,
  FoodCategory,
  FoodQuality,
  Nutrients,
  ProteinQuality,
  RecipeQuality,
} from "./types.ts";

/**
 * Qualidade dos alimentos (sempre uma estimativa): categoria, qualidade da
 * proteína, velocidade de absorção do carboidrato e qualidade da gordura, além
 * dos alertas de rotulagem frontal (lupa da ANVISA).
 */

export const FOOD_CATEGORIES: { id: FoodCategory; label: string }[] = [
  { id: "cereais", label: "Cereais" },
  { id: "leguminosas", label: "Leguminosas" },
  { id: "carnes", label: "Carnes" },
  { id: "frutos_mar", label: "Frutos do mar" },
  { id: "ovos", label: "Ovos" },
  { id: "laticinios", label: "Laticínios" },
  { id: "soja", label: "Soja" },
  { id: "nozes", label: "Nozes e sementes" },
  { id: "frutas", label: "Frutas" },
  { id: "hortalicas", label: "Hortaliças" },
  { id: "oleos", label: "Óleos" },
  { id: "doces", label: "Doces" },
  { id: "bebidas", label: "Bebidas" },
  { id: "outros", label: "Outros" },
];

export const categoryLabel = (id: FoodCategory | undefined) => FOOD_CATEGORIES.find((c) => c.id === id)?.label;

export const PROTEIN_LABELS: Record<ProteinQuality, string> = { complete: "Completa", medium: "Média", incomplete: "Incompleta" };
export const CARB_LABELS: Record<CarbSpeed, string> = { fast: "Rápido", moderate: "Moderado", slow: "Lento" };
export const FAT_LABELS: Record<FatQuality, string> = { good: "Boas", mixed: "Mistas", bad: "Ruins" };

/** O que cada categoria sugere (o usuário pode trocar). */
const CATEGORY_DEFAULTS: Record<FoodCategory, { protein?: ProteinQuality; carbSpeed?: CarbSpeed; fat?: FatQuality }> = {
  cereais: { protein: "incomplete", carbSpeed: "moderate" },
  leguminosas: { protein: "incomplete", carbSpeed: "slow" },
  carnes: { protein: "complete" },
  frutos_mar: { protein: "complete", fat: "good" },
  ovos: { protein: "complete" },
  laticinios: { protein: "complete", carbSpeed: "moderate" },
  soja: { protein: "complete", carbSpeed: "slow" },
  nozes: { protein: "medium", carbSpeed: "slow", fat: "good" },
  frutas: { protein: "incomplete", carbSpeed: "moderate" },
  hortalicas: { protein: "incomplete", carbSpeed: "slow" },
  oleos: {},
  doces: { protein: "incomplete", carbSpeed: "fast" },
  bebidas: { carbSpeed: "fast" },
  outros: {},
};

/** Velocidade do carboidrato pela categoria e pela proporção de fibra. Sem carboidrato relevante, null. */
export function estimateCarbSpeed(category: FoodCategory | undefined, n: Nutrients): CarbSpeed | null {
  if (n.carbsTotal < 5) return null;
  const fiberRatio = n.fiber != null ? n.fiber / n.carbsTotal : null;
  const sugarRatio = n.sugars != null ? n.sugars / n.carbsTotal : null;
  if (fiberRatio != null && fiberRatio >= 0.15) return "slow";
  if (sugarRatio != null && sugarRatio >= 0.6 && (fiberRatio ?? 0) < 0.05) return "fast";
  const byCategory = category ? CATEGORY_DEFAULTS[category].carbSpeed : undefined;
  if (byCategory) return byCategory;
  if (fiberRatio != null && fiberRatio < 0.03) return "fast";
  return "moderate";
}

/** Qualidade da gordura pela proporção saturada/mono/poli/trans (quando há dados). */
export function estimateFatQuality(category: FoodCategory | undefined, n: Nutrients): FatQuality | null {
  if (n.fat < 1) return null;
  if ((n.transFat ?? 0) >= 0.5) return "bad";
  const sat = n.saturatedFat;
  const unsat = (n.monounsaturatedFat ?? 0) + (n.polyunsaturatedFat ?? 0);
  if (sat != null && (n.monounsaturatedFat != null || n.polyunsaturatedFat != null) && sat + unsat > 0) {
    const share = sat / (sat + unsat);
    return share < 0.3 ? "good" : share < 0.5 ? "mixed" : "bad";
  }
  return category ? (CATEGORY_DEFAULTS[category].fat ?? null) : null;
}

export interface EffectiveQuality {
  category?: FoodCategory;
  protein: ProteinQuality | null;
  carbSpeed: CarbSpeed | null;
  fat: FatQuality | null;
  /** true quando o valor é a sugestão (não foi escolhido pelo usuário). */
  estimated: { category: boolean; protein: boolean; carbSpeed: boolean; fat: boolean };
}

/** Sugestão pela categoria e pelos nutrientes. */
export function suggestQuality(category: FoodCategory | undefined, n: Nutrients) {
  return {
    protein: n.protein >= 1 && category ? (CATEGORY_DEFAULTS[category].protein ?? null) : null,
    carbSpeed: estimateCarbSpeed(category, n),
    fat: estimateFatQuality(category, n),
  };
}

/** Palavras do nome que indicam a categoria (a primeira que bater vale). */
const NAME_HINTS: [FoodCategory, RegExp][] = [
  ["frutos_mar", /(?<!\p{L})(camar[aã]o|camar[oõ]es|lula|polvo|mexilh[aã]o|ostra|marisco|siri|caranguejo|lagosta|vieira|sururu|frutos? do mar)(?!\p{L})/u],
  ["carnes", /(?<!\p{L})(carne|frango|peito|coxa|sobrecoxa|bife|patinho|alcatra|picanha|maminha|fraldinha|cupim|ac[eé]m|cox[aã]o|lombo|pernil|bacon|presunto|salsicha|lingui[cç]a|peru|chester|hamb[uú]rguer|almôndega|alm[oô]ndega|carne mo[ií]da|f[ií]gado|peixe|til[aá]pia|salm[aã]o|atum|sardinha|bacalhau|merluza|pescada|cação|ca[cç][aã]o)(?!\p{L})/u],
  ["ovos", /(?<!\p{L})(ovos?|clara|gema|omelete)(?!\p{L})/u],
  ["soja", /(?<!\p{L})(soja|tofu|edamame|pts)(?!\p{L})/u],
  ["laticinios", /(?<!\p{L})(leite|iogurte|queijo|requeij[aã]o|ricota|cottage|coalhada|kefir|whey|creme de leite|nata|mussarela|muçarela|parmes[aã]o)(?!\p{L})/u],
  ["leguminosas", /(?<!\p{L})(feij[aã]o|lentilha|gr[aã]o[- ]de[- ]bico|ervilha|fava)(?!\p{L})/u],
  ["nozes", /(?<!\p{L})(castanha|noz|nozes|am[eê]ndoa|amendoim|avel[aã]|pistache|macad[aâ]mia|chia|linha[cç]a|gergelim|semente|pasta de amendoim)(?!\p{L})/u],
  ["oleos", /(?<!\p{L})([oó]leo|azeite|manteiga|margarina|banha)(?!\p{L})/u],
  ["doces", /(?<!\p{L})(chocolate|bolo|biscoito|bolacha|doce|brigadeiro|sorvete|pudim|a[cç][uú]car|mel|geleia|gel[eé]ia|bala|pa[cç]oca|torta|cookie)(?!\p{L})/u],
  ["bebidas", /(?<!\p{L})(suco|refrigerante|cerveja|vinho|caf[eé]|ch[aá]|bebida|isot[oô]nico|energ[eé]tico|[aá]gua de coco)(?!\p{L})/u],
  ["cereais", /(?<!\p{L})(arroz|aveia|p[aã]o|macarr[aã]o|massa|trigo|farinha|milho|cuscuz|tapioca|granola|quinoa|cevada|centeio|torrada|cereal|biscoito de arroz)(?!\p{L})/u],
  ["frutas", /(?<!\p{L})(banana|ma[cç][aã]|laranja|mam[aã]o|manga|uva|morango|abacaxi|melancia|mel[aã]o|pera|p[eê]ssego|kiwi|lim[aã]o|abacate|goiaba|maracuj[aá]|a[cç]a[ií]|ameixa|fruta)(?!\p{L})/u],
  ["hortalicas", /(?<!\p{L})(alface|tomate|cenoura|br[oó]colis|couve|espinafre|abobrinha|ab[oó]bora|berinjela|pepino|cebola|alho|batata|mandioca|aipim|inhame|beterraba|chuchu|repolho|piment[aã]o|vagem|quiabo|r[uú]cula|agri[aã]o|salada|legumes?)(?!\p{L})/u],
];

/** Categoria sugerida pelo nome do alimento (só uma sugestão; o usuário confirma ou troca). */
export function suggestCategory(name: string | undefined): FoodCategory | undefined {
  const n = (name ?? "").toLowerCase();
  if (!n.trim()) return undefined;
  return NAME_HINTS.find(([, re]) => re.test(n))?.[0];
}

/**
 * Qualidade a exibir: a escolhida pelo usuário ou, na falta, a sugerida.
 * Sem categoria escolhida, vale a sugerida pelo nome.
 */
export function effectiveQuality(food: { quality?: FoodQuality; per100g: Nutrients; name?: string }): EffectiveQuality {
  const q = food.quality ?? {};
  const category = q.category ?? suggestCategory(food.name);
  const s = suggestQuality(category, food.per100g);
  return {
    category,
    protein: q.protein !== undefined ? q.protein : s.protein,
    carbSpeed: q.carbSpeed !== undefined ? q.carbSpeed : s.carbSpeed,
    fat: q.fat !== undefined ? q.fat : s.fat,
    estimated: { category: !q.category && !!category, protein: q.protein === undefined, carbSpeed: q.carbSpeed === undefined, fat: q.fat === undefined },
  };
}

export const PROTEIN_SCORE: Record<ProteinQuality, number> = { complete: 1, medium: 0.5, incomplete: 0 };

const scoreToProtein = (score: number): ProteinQuality =>
  score >= 0.75 ? "complete" : score >= 0.4 ? "medium" : "incomplete";

/**
 * Qualidade de uma receita. A proteína é a combinação ponderada pela proteína
 * de cada ingrediente; cereal + leguminosa se completam (a parte pareada conta
 * como completa).
 */
export function recipeQuality(
  parts: { grams: number; per100g: Nutrients; proteinScore?: number | null; category?: FoodCategory }[],
  per100g: Nutrients,
): RecipeQuality {
  let weighted = 0;
  let known = 0;
  let cereal = 0;
  let legume = 0;
  for (const p of parts) {
    const protein = (p.per100g.protein * p.grams) / 100;
    if (protein <= 0 || p.proteinScore == null) continue;
    weighted += p.proteinScore * protein;
    known += protein;
    if (p.category === "cereais" && p.proteinScore < 1) cereal += protein;
    if (p.category === "leguminosas" && p.proteinScore < 1) legume += protein;
  }
  let proteinScore: number | null = null;
  let protein: ProteinQuality | null = null;
  let proteinNote: string | undefined;
  if (known > 0) {
    // Cada grama de leguminosa completa um de cereal (e vice-versa).
    const paired = 2 * Math.min(cereal, legume);
    proteinScore = Math.min(1, (weighted + paired) / known);
    protein = scoreToProtein(proteinScore);
    if (paired > 0 && protein !== "incomplete") proteinNote = "cereal e leguminosa se completam";
    else if (protein !== "complete" && cereal > 0 && legume === 0)
      proteinNote = "combine com uma leguminosa (ex.: feijão) para completar";
    else if (protein !== "complete" && legume > 0 && cereal === 0)
      proteinNote = "combine com um cereal (ex.: arroz) para completar";
  }
  // Carboidrato: velocidade dos ingredientes ponderada pelo carboidrato.
  const speedScore: Record<CarbSpeed, number> = { slow: 0, moderate: 1, fast: 2 };
  let carbW = 0;
  let carbSum = 0;
  for (const p of parts) {
    const carbs = (p.per100g.carbsTotal * p.grams) / 100;
    const speed = estimateCarbSpeed(p.category, p.per100g);
    if (carbs <= 0 || !speed) continue;
    carbW += speedScore[speed] * carbs;
    carbSum += carbs;
  }
  const carbSpeed: CarbSpeed | null =
    carbSum > 0 && per100g.carbsTotal >= 5 ? (carbW / carbSum < 0.67 ? "slow" : carbW / carbSum < 1.34 ? "moderate" : "fast") : null;
  return { protein, proteinNote, proteinScore, carbSpeed, fat: estimateFatQuality(undefined, per100g) };
}

/** Pontuação da proteína de um alimento (para entrar na qualidade de uma receita). */
export function foodProteinScore(food: { quality?: FoodQuality; per100g: Nutrients; name?: string }): number | null {
  const p = effectiveQuality(food).protein;
  return p ? PROTEIN_SCORE[p] : null;
}

/**
 * Alertas de rotulagem frontal (RDC 429/2020, lupa da ANVISA), por 100 g em
 * sólidos (ou 100 ml em bebidas): açúcar adicionado, gordura saturada e sódio.
 */
export function labelingAlerts(n: Nutrients, category?: FoodCategory): string[] {
  const liquid = category === "bebidas";
  const alerts: string[] = [];
  if ((n.addedSugars ?? 0) >= (liquid ? 7.5 : 15)) alerts.push("Alto em açúcar adicionado");
  if ((n.saturatedFat ?? 0) >= (liquid ? 3 : 6)) alerts.push("Alto em gordura saturada");
  if ((n.sodiumMg ?? 0) >= (liquid ? 300 : 600)) alerts.push("Alto em sódio");
  return alerts;
}

/** Categoria a partir do grupo da TACO (e do nome, para os derivados de soja). */
export function tacoCategory(group: string | null | undefined, name: string): FoodCategory | undefined {
  if (/^soja\b/i.test(name)) return "soja";
  if (!group) return undefined;
  const g = group.toLowerCase();
  if (g.startsWith("cereais")) return "cereais";
  if (g.startsWith("leguminosas")) return "leguminosas";
  if (g.startsWith("pescados")) return /(?<!\p{L})(camar[aã]o|lula|polvo|mexilh[aã]o|ostra|marisco|siri|caranguejo|lagosta|vieira|sururu)(?!\p{L})/iu.test(name) ? "frutos_mar" : "carnes";
  if (g.startsWith("carnes")) return "carnes";
  if (g.startsWith("ovos")) return "ovos";
  if (g.startsWith("leite")) return "laticinios";
  if (g.startsWith("nozes")) return "nozes";
  if (g.startsWith("frutas")) return "frutas";
  if (g.startsWith("verduras")) return "hortalicas";
  if (g.startsWith("gorduras")) return "oleos";
  if (g.startsWith("produtos açucarados")) return "doces";
  if (g.startsWith("bebidas")) return "bebidas";
  return "outros";
}
