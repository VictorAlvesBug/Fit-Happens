/**
 * Sequência de dias registrados e conquistas.
 * Um dia conta com pelo menos um lançamento de alimento. Dia futuro não conta
 * (o lançamento é permitido, mas só vale quando o dia chega). A sequência é sempre
 * calculada das datas do diário, nunca guardada à parte.
 */

const DAY_MS = 24 * 3600 * 1000;
const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromTime = (t: number) => new Date(t).toISOString().slice(0, 10);

export interface StreakSummary {
  /** Dias seguidos até hoje. Se hoje ainda está vazio, vale a sequência que terminou ontem. */
  current: number;
  /** true quando hoje ainda não tem lançamento (a sequência de ontem segue de pé até a meia-noite). */
  todayEmpty: boolean;
  /** Maior sequência já registrada. */
  record: number;
}

/** Datas distintas até hoje, em ordem crescente (datas futuras ficam de fora). */
export function countedDays(dates: string[], today: string): string[] {
  return [...new Set(dates.filter((d) => d <= today))].sort();
}

export function computeStreak(dates: string[], today: string): StreakSummary {
  const days = countedDays(dates, today);
  const set = new Set(days);
  let record = 0;
  let run = 0;
  let prev: number | null = null;
  for (const d of days) {
    const t = toTime(d);
    run = prev != null && t - prev === DAY_MS ? run + 1 : 1;
    if (run > record) record = run;
    prev = t;
  }
  const todayEmpty = !set.has(today);
  let t = toTime(today) - (todayEmpty ? DAY_MS : 0);
  let current = 0;
  while (set.has(fromTime(t))) {
    current++;
    t -= DAY_MS;
  }
  return { current, todayEmpty, record };
}

/** Quantos dias do mês de `month` (AAAA-MM) têm lançamento, e quantos já passaram até hoje (inclusive). */
export function monthProgress(dates: string[], month: string, today: string): { logged: number; elapsed: number; total: number } {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const total = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = `${month}-${String(total).padStart(2, "0")}`;
  const end = today < last ? today : last;
  const elapsed = end < `${month}-01` ? 0 : Number(end.slice(8, 10));
  const logged = countedDays(dates, today).filter((d) => d.startsWith(month)).length;
  return { logged, elapsed, total };
}

/** Algum mês do calendário já acabado (ou fechado hoje) com todos os dias registrados. */
export function hasCompleteMonth(dates: string[], today: string): boolean {
  const byMonth = new Map<string, number>();
  for (const d of countedDays(dates, today)) byMonth.set(d.slice(0, 7), (byMonth.get(d.slice(0, 7)) ?? 0) + 1);
  for (const [month, n] of byMonth) {
    const [y, m] = month.split("-").map(Number) as [number, number];
    if (n === new Date(Date.UTC(y, m, 0)).getUTCDate()) return true;
  }
  return false;
}

export type AchievementGroup = "sequencia" | "registro" | "metas" | "corpo";
export type AchievementLevel = "iniciante" | "intermediario" | "avancado";

export const ACHIEVEMENT_GROUPS: { id: AchievementGroup; title: string }[] = [
  { id: "sequencia", title: "Sequência" },
  { id: "registro", title: "Registro" },
  { id: "metas", title: "Metas" },
  { id: "corpo", title: "Corpo" },
];

export const LEVEL_NAMES: Record<AchievementLevel, string> = { iniciante: "Iniciante", intermediario: "Intermediário", avancado: "Avançado" };

export interface AchievementDef {
  key: string;
  group: AchievementGroup;
  level: AchievementLevel;
  icon: string;
  title: string;
  hint: string;
}

/** Chave de sequência de 7, 30, 100 e depois a cada 100 dias: "streak-200", "streak-300"... */
export const streakKey = (days: number) => `streak-${days}`;

/** Marcos de sequência que a maior sequência (recorde) já alcançou: 7, 30, 100, 200, 300... */
export function streakMilestonesReached(record: number): number[] {
  const out = [7, 30].filter((n) => record >= n);
  for (let n = 100; n <= record; n += 100) out.push(n);
  return out;
}

/** Próximo marco de sequência depois de `record`. */
export function nextStreakMilestone(record: number): number {
  if (record < 7) return 7;
  if (record < 30) return 30;
  return (Math.floor(record / 100) + 1) * 100;
}

/** Famílias com níveis: o valor medido (em `AchievementStats`) e os níveis, do mais fácil ao mais difícil. */
export interface AchievementFamily {
  id: "onTarget" | "protein" | "trio" | "fiber" | "timeline";
  prefix: string;
  group: AchievementGroup;
  icon: string;
  title: string;
  /** Como "dias seguidos", "dias no total" ou "meses seguidos". */
  unit: string;
  hint: string;
  levels: { n: number; level: AchievementLevel }[];
}

export const ACHIEVEMENT_FAMILIES: AchievementFamily[] = [
  {
    id: "onTarget", prefix: "on-target", group: "metas", icon: "🎯", title: "Na medida", unit: "dias seguidos",
    hint: "Calorias a até 10% da meta, para mais ou para menos",
    levels: [{ n: 7, level: "iniciante" }, { n: 14, level: "intermediario" }, { n: 30, level: "avancado" }],
  },
  {
    id: "protein", prefix: "protein", group: "metas", icon: "💪", title: "Proteína em dia", unit: "dias seguidos",
    hint: "Bata a meta de proteína",
    levels: [{ n: 7, level: "iniciante" }, { n: 30, level: "intermediario" }, { n: 60, level: "avancado" }],
  },
  {
    id: "trio", prefix: "trio", group: "metas", icon: "✅", title: "Trio certeiro", unit: "dias no total",
    hint: "Calorias e os três macros a até 10% da meta no mesmo dia",
    levels: [{ n: 10, level: "intermediario" }, { n: 50, level: "avancado" }, { n: 100, level: "avancado" }],
  },
  {
    id: "fiber", prefix: "fiber", group: "metas", icon: "🌾", title: "Fibra em dia", unit: "dias seguidos",
    hint: "25 g de fibra ou mais",
    levels: [{ n: 7, level: "iniciante" }, { n: 14, level: "intermediario" }, { n: 30, level: "avancado" }],
  },
  {
    id: "timeline", prefix: "timeline", group: "corpo", icon: "📸", title: "Linha do tempo", unit: "meses seguidos",
    hint: "Registre o corpo com foto todo mês",
    levels: [{ n: 3, level: "intermediario" }, { n: 6, level: "intermediario" }, { n: 12, level: "avancado" }],
  },
];

/** Medidas que dão os níveis das famílias (a maior marca já alcançada, ou o total). */
export type AchievementStats = Record<AchievementFamily["id"], number>;

export const emptyStats = (): AchievementStats => ({ onTarget: 0, protein: 0, trio: 0, fiber: 0, timeline: 0 });

/** Conquistas avulsas (um nível só). */
const SINGLE_ACHIEVEMENTS: AchievementDef[] = [
  { key: "first-recipe", group: "registro", level: "iniciante", icon: "🍳", title: "Primeira receita", hint: "Crie uma receita" },
  { key: "first-favorite-meal", group: "registro", level: "iniciante", icon: "⭐", title: "Primeira favorita", hint: "Salve uma refeição como favorita" },
  { key: "complete-month", group: "registro", level: "intermediario", icon: "📅", title: "Mês completo", hint: "Registre todos os dias de um mês" },
  { key: "first-body-log", group: "corpo", level: "iniciante", icon: "📏", title: "Primeiro registro", hint: "Registre uma medida ou foto do corpo" },
];

/** Nível de dificuldade de uma sequência: 7 iniciante, 30 intermediário, 100 ou mais avançado. */
export const streakLevel = (days: number): AchievementLevel => (days >= 100 ? "avancado" : days >= 30 ? "intermediario" : "iniciante");

/** Todas as conquistas fixas, na ordem da tela (as de sequência acima de 100 dias aparecem conforme o recorde). */
export const STATIC_ACHIEVEMENTS: AchievementDef[] = [
  ...[7, 30, 100].map((n) => ({ key: streakKey(n), group: "sequencia" as const, level: streakLevel(n), icon: "🏅", title: `${n} dias`, hint: `${n} dias seguidos registrando` })),
  ...SINGLE_ACHIEVEMENTS,
  ...ACHIEVEMENT_FAMILIES.flatMap((f) =>
    f.levels.map((l) => ({ key: `${f.prefix}-${l.n}`, group: f.group, level: l.level, icon: f.icon, title: `${f.title} ${l.n}`, hint: `${f.hint}: ${l.n} ${f.unit}` })),
  ),
];

/** Total de conquistas possíveis hoje: as fixas mais os marcos de sequência acima de 100 já ganhos. */
export function achievementTotal(earnedKeys: string[]): number {
  const extra = earnedKeys.filter((k) => k.startsWith("streak-") && Number(k.slice(7)) > 100).length;
  return STATIC_ACHIEVEMENTS.length + extra;
}

export function achievementDef(key: string): AchievementDef | undefined {
  if (key.startsWith("streak-")) {
    const n = Number(key.slice(7));
    return Number.isFinite(n) ? { key, group: "sequencia", level: streakLevel(n), icon: "🏅", title: `${n} dias`, hint: `${n} dias seguidos registrando` } : undefined;
  }
  return STATIC_ACHIEVEMENTS.find((a) => a.key === key);
}

export function achievementTitle(key: string): string {
  if (key.startsWith("streak-")) return `${key.slice(7)} dias seguidos`;
  return achievementDef(key)?.title ?? key;
}

/** Texto curto do aviso ao ganhar. */
export function achievementMessage(key: string): string {
  const n = key.startsWith("streak-") ? Number(key.slice(7)) : 0;
  if (n === 7) return "Uma semana inteira registrando. Isso é hábito se formando.";
  if (n === 30) return "Um mês inteiro de registros. Que constância!";
  if (n >= 100) return `${n} dias seguidos. Poucos chegam até aqui.`;
  if (key === "first-recipe") return "Sua primeira receita está salva e pronta para lançar.";
  if (key === "first-favorite-meal") return "Agora dá para lançar essa refeição com um toque.";
  if (key === "complete-month") return "Todos os dias do mês com registro.";
  if (key === "first-body-log") return "Acompanhar o corpo ajuda a entender o resultado.";
  const fam = ACHIEVEMENT_FAMILIES.find((f) => key.startsWith(`${f.prefix}-`));
  if (fam) return `${fam.hint}: ${key.slice(fam.prefix.length + 1)} ${fam.unit}.`;
  return "";
}

/** Chaves das famílias alcançadas pelas medidas. */
export function familyKeysReached(stats: AchievementStats): string[] {
  return ACHIEVEMENT_FAMILIES.flatMap((f) => f.levels.filter((l) => stats[f.id] >= l.n).map((l) => `${f.prefix}-${l.n}`));
}

/** Um dia com os totais e a meta que valia nele (fibra null = alimentos sem esse dado). */
export interface DayTotalsForAchievements {
  date: string;
  kcal: number;
  carbs: number;
  fat: number;
  protein: number;
  fiber: number | null;
  goals: { kcal: number; carbs: number; fat: number; protein: number };
}

const within10 = (value: number, goal: number) => goal > 0 && Math.abs(value - goal) / goal <= 0.1;

/**
 * Medidas das famílias de metas. "Na medida" e "Trio certeiro" só olham dias já fechados
 * (antes de hoje), porque o dia de hoje ainda pode mudar. Proteína e fibra só sobem, então hoje conta.
 */
export function goalStats(days: DayTotalsForAchievements[], today: string): Pick<AchievementStats, "onTarget" | "protein" | "trio" | "fiber"> {
  const onTarget: string[] = [];
  const protein: string[] = [];
  const fiber: string[] = [];
  let trio = 0;
  for (const d of days) {
    if (d.date > today) continue;
    if (d.date < today) {
      if (within10(d.kcal, d.goals.kcal)) {
        onTarget.push(d.date);
        if (within10(d.carbs, d.goals.carbs) && within10(d.fat, d.goals.fat) && within10(d.protein, d.goals.protein)) trio++;
      }
    }
    if (d.goals.protein > 0 && d.protein >= d.goals.protein) protein.push(d.date);
    if (d.fiber != null && d.fiber >= 25) fiber.push(d.date);
  }
  return {
    onTarget: computeStreak(onTarget, today).record,
    protein: computeStreak(protein, today).record,
    fiber: computeStreak(fiber, today).record,
    trio,
  };
}

/** Maior sequência de meses seguidos (AAAA-MM) em `months`. */
export function longestMonthRun(months: string[]): number {
  const idx = [...new Set(months)].map((m) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7))).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  let prev = -10;
  for (const i of idx) {
    run = i === prev + 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = i;
  }
  return best;
}

export interface AchievementView {
  key: string;
  earnedAt: string;
  /** false até o app mostrar o aviso de conquista. */
  seen: boolean;
}

/** GET /api/streak */
export interface StreakResponse {
  /** Datas (AAAA-MM-DD) com lançamento, só dos últimos 400 dias até hoje: dá para montar o calendário. */
  days: string[];
  current: number;
  todayEmpty: boolean;
  record: number;
  /** Dias com lançamento no mês de hoje, e quantos dias do mês já passaram. */
  monthLogged: number;
  monthElapsed: number;
  achievements: AchievementView[];
  /** Medidas das famílias de conquistas (para mostrar "9 de 14"). */
  stats: AchievementStats;
}
