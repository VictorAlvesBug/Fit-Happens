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

export type AchievementKey = "streak-7" | "streak-30" | "streak-100" | "first-recipe" | "first-favorite-meal" | "complete-month" | "first-body-log";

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

export const OTHER_ACHIEVEMENTS: { key: string; title: string; hint: string }[] = [
  { key: "first-recipe", title: "Primeira receita", hint: "Crie uma receita" },
  { key: "first-favorite-meal", title: "Primeira refeição favorita", hint: "Salve uma refeição como favorita" },
  { key: "complete-month", title: "Mês completo", hint: "Registre todos os dias de um mês" },
  { key: "first-body-log", title: "Primeiro registro do corpo", hint: "Registre uma medida ou foto" },
];

export function achievementTitle(key: string): string {
  if (key.startsWith("streak-")) return `${key.slice(7)} dias seguidos`;
  return OTHER_ACHIEVEMENTS.find((a) => a.key === key)?.title ?? key;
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
  return "";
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
}
