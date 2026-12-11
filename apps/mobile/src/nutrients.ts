import { NUTRIENT_INFO, type ReportNutrient } from "@fit-happens/shared";
import { addDays, fmt } from "@/format";
import type { Palette } from "@/theme";

/** Formatação de nutrientes e de datas do Progresso e de "Nutrientes do dia". */

/** "1.320 mg", "0,2 g", "760 kcal" ou "—" quando não há dado. */
export function fmtNutrient(key: ReportNutrient, value: number | null | undefined, withUnit = true): string {
  if (value == null) return "—";
  const info = NUTRIENT_INFO[key];
  const decimals = value !== 0 && Math.abs(value) < 10 ? info.decimals : 0;
  return withUnit ? `${fmt(value, decimals)} ${info.unit}` : fmt(value, decimals);
}

/** Na meta = ±10%; abaixo; acima. */
export type GoalStatus = "ok" | "under" | "over";
export function goalStatus(value: number, goal: number): GoalStatus {
  if (goal <= 0) return value > 0 ? "over" : "ok";
  if (value > goal * 1.1) return "over";
  if (value < goal * 0.9) return "under";
  return "ok";
}

export const statusColors = (c: Palette) => ({
  bar: { ok: c.chartOk, under: c.chartUnder, over: c.chartOver },
  soft: { ok: c.positiveSoft, under: c.warningSoft, over: c.negativeSoft },
  ink: { ok: c.positive, under: c.warning, over: c.negative },
});

// ---------- Datas ----------

export const WEEKDAYS_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const MONTHS_SHORT = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const MONTHS_LONG = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

const weekday = (iso: string) => new Date(`${iso}T12:00:00`).getDay();

/** Segunda-feira da semana da data (semanas de segunda a domingo). */
export const mondayOf = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7));

export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(ny, nm, 0).getDate();
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export const firstOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`;
export const lastOfMonth = (iso: string) => addDays(firstOfMonth(addMonths(firstOfMonth(iso), 1)), -1);

/** "07/12" ou, se pedir o ano, "07/12/2026". */
export function dayMonth(iso: string, withYear = false): string {
  const [y, m, d] = iso.split("-");
  return withYear ? `${d}/${m}/${y}` : `${d}/${m}`;
}

/** "07/12 a 13/12"; com o ano só quando o intervalo atravessa anos. */
export function rangeLabel(from: string, to: string): string {
  const crosses = from.slice(0, 4) !== to.slice(0, 4);
  return `${dayMonth(from, crosses)} a ${dayMonth(to, crosses)}`;
}

/** "Seg", "Ter"... */
export const weekdayShort = (iso: string) => WEEKDAYS_SHORT[weekday(iso)]!;

/** "dez" ou "dez/25". */
export function monthShort(iso: string, withYear = false): string {
  const m = MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]!;
  return withYear ? `${m}/${iso.slice(2, 4)}` : m;
}

/** "Dezembro de 2026". */
export const monthLong = (iso: string) => `${MONTHS_LONG[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
