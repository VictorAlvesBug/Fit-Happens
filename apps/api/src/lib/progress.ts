import type { Db } from "mongodb";
import {
  REPORT_NUTRIENTS,
  emptyValues,
  goalsAt,
  goalsForDate,
  totalNutrients,
  type ContributorsResponse,
  type GoalsConfig,
  type MacroGoals,
  type NutrientTotals,
  type ProgressGroup,
  type ProgressResponse,
  type ProgressRow,
  type ReportNutrient,
} from "@fit-happens/shared";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { getUser } from "./users.ts";

/**
 * Progresso: totais por dia a partir do snapshot de cada lançamento
 * (nutrientes por 100 g × gramas), com a meta de cada dia. A agregação em
 * semanas (seg a dom) ou meses é feita aqui, para períodos longos não
 * mandarem centenas de dias ao app. Dias sem lançamento não entram nas médias.
 * A meta de cada dia é a que valia naquele dia (histórico de metas do usuário).
 */

export interface DayData {
  date: string;
  /** null = dia sem lançamento. */
  totals: NutrientTotals | null;
  goals: MacroGoals;
}

const DAY_MS = 24 * 3600 * 1000;
const toTime = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const fromTime = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Todas as datas de from a to (inclusive). */
export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = toTime(from); t <= toTime(to); t += DAY_MS) out.push(fromTime(t));
  return out;
}

export const daysBetween = (from: string, to: string) => Math.round((toTime(to) - toTime(from)) / DAY_MS) + 1;

/** Segunda-feira da semana da data. */
export function mondayOf(iso: string): string {
  const t = toTime(iso);
  const weekday = new Date(t).getUTCDay(); // 0 = domingo
  return fromTime(t - ((weekday + 6) % 7) * DAY_MS);
}

function groupKey(date: string, group: ProgressGroup): string {
  if (group === "week") return mondayOf(date);
  if (group === "month") return date.slice(0, 7);
  return date;
}

/** Junta dias numa linha: média por dia com lançamento, parciais e meta média. */
export function aggregate(days: DayData[]): ProgressRow {
  const logged = days.filter((d) => d.totals);
  const base = logged.length ? logged : days;
  const avg = emptyValues(null);
  const partial = new Set<ReportNutrient>();
  for (const key of REPORT_NUTRIENTS) {
    const known = logged.map((d) => d.totals!.values[key]).filter((v): v is number => v != null);
    if (known.length) avg[key] = known.reduce((a, b) => a + b, 0) / known.length;
    if (logged.some((d) => d.totals!.partial.includes(key))) partial.add(key);
  }
  const goalAvg = (k: keyof MacroGoals) => (base.length ? base.reduce((s, d) => s + d.goals[k], 0) / base.length : 0);
  return {
    start: days[0]?.date ?? "",
    end: days[days.length - 1]?.date ?? "",
    daysLogged: logged.length,
    daysTotal: days.length,
    avg,
    partial: REPORT_NUTRIENTS.filter((k) => partial.has(k)),
    goals: { kcal: goalAvg("kcal"), carbs: goalAvg("carbs"), fat: goalAvg("fat"), protein: goalAvg("protein") },
  };
}

/** Monta os dias do intervalo a partir dos lançamentos e agrupa. */
export function buildProgress(
  entries: { date: string; grams: number; snapshot: { per100g: object } }[],
  goals: GoalsConfig | ((date: string) => GoalsConfig),
  range: { from: string; to: string; group: ProgressGroup; firstDate: string | null },
): ProgressResponse {
  const byDate = new Map<string, typeof entries>();
  for (const e of entries) {
    const list = byDate.get(e.date);
    if (list) list.push(e);
    else byDate.set(e.date, [e]);
  }
  const days: DayData[] = datesBetween(range.from, range.to).map((date) => {
    const list = byDate.get(date);
    return {
      date,
      totals: list?.length ? totalNutrients(list.map((e) => ({ grams: e.grams, per100g: e.snapshot.per100g }))) : null,
      goals: goalsForDate(typeof goals === "function" ? goals(date) : goals, date),
    };
  });
  const groups = new Map<string, DayData[]>();
  for (const d of days) {
    const key = groupKey(d.date, range.group);
    const list = groups.get(key);
    if (list) list.push(d);
    else groups.set(key, [d]);
  }
  return {
    from: range.from,
    to: range.to,
    group: range.group,
    firstDate: range.firstDate,
    summary: aggregate(days),
    rows: [...groups.values()].map(aggregate),
  };
}

/** Limite de dias por agrupamento (evita respostas enormes). */
export const MAX_DAYS: Record<ProgressGroup, number> = { day: 400, week: 3700, month: 7400 };

export async function getProgress(
  db: Db,
  userId: string,
  query: { from?: string; to: string; group: ProgressGroup },
): Promise<ProgressResponse> {
  const user = await getUser(db, userId);
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  const c = collections(db).diaryEntries;
  const first = await c.find({ ownerId: userId }, { projection: { date: 1 } }).sort({ date: 1 }).limit(1).next();
  const firstDate = first?.date ?? null;
  // Sem "from": desde o primeiro lançamento.
  const from = query.from ?? (firstDate && firstDate < query.to ? firstDate : query.to);
  if (from > query.to) throw new HttpError(400, "O início do período deve ser antes do fim");
  if (daysBetween(from, query.to) > MAX_DAYS[query.group]) {
    throw new HttpError(400, "Período longo demais para esse agrupamento");
  }
  const entries = await c
    .find({ ownerId: userId, date: { $gte: from, $lte: query.to } }, { projection: { date: 1, grams: 1, "snapshot.per100g": 1 } })
    .toArray();
  return buildProgress(entries, (date) => goalsAt(user.settings, date).goals, { from, to: query.to, group: query.group, firstDate });
}

/**
 * Quem mais contribuiu com um nutriente entre `from` e `to`: soma por alimento, abrindo as
 * receitas lançadas em ingredientes (na parte do prato). Só entra quem tem o valor conhecido.
 */
export async function getContributors(
  db: Db,
  userId: string,
  q: { from: string; to: string; nutrient: ReportNutrient; limit?: number },
): Promise<ContributorsResponse> {
  if (!(REPORT_NUTRIENTS as readonly string[]).includes(q.nutrient)) throw new HttpError(400, "Nutriente inválido");
  if (q.from > q.to) throw new HttpError(400, "O início do período é depois do fim");
  if (daysBetween(q.from, q.to) > 800) throw new HttpError(400, "Período longo demais");
  const entries = await collections(db)
    .diaryEntries.find({ ownerId: userId, date: { $gte: q.from, $lte: q.to } })
    .toArray();
  const sums = new Map<string, number>();
  const add = (name: string, value: number | null | undefined) => {
    if (value == null || !Number.isFinite(value) || value <= 0) return;
    sums.set(name, (sums.get(name) ?? 0) + value);
  };
  for (const e of entries) {
    const recipe = e.type === "recipe" ? e.snapshot.recipe : undefined;
    if (recipe && recipe.totalWeightG > 0) {
      const share = e.grams / recipe.totalWeightG;
      for (const i of recipe.ingredients) {
        const per = i.per100g[q.nutrient];
        if (per != null) add(i.name, (per * i.grams * share) / 100);
      }
    } else {
      const per = e.snapshot.per100g[q.nutrient];
      if (per != null) add(e.snapshot.name, (per * e.grams) / 100);
    }
  }
  const total = [...sums.values()].reduce((t, v) => t + v, 0);
  const items = [...sums]
    .sort((a, b) => b[1] - a[1])
    .slice(0, q.limit ?? 10)
    .map(([name, value]) => ({ name, value, share: total > 0 ? value / total : 0 }));
  return { nutrient: q.nutrient, from: q.from, to: q.to, total, items };
}
