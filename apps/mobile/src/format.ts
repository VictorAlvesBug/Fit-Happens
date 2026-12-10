import { scaleNutrients, type DiaryEntry, type Nutrients } from "@fit-happens/shared";

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export const todayISO = () => toISODate(new Date());

/** "Hoje", "Ontem", "Amanhã" ou "qua., 10 de dez.". */
export function dayLabel(iso: string): string {
  const today = todayISO();
  if (iso === today) return "Hoje";
  if (iso === addDays(today, -1)) return "Ontem";
  if (iso === addDays(today, 1)) return "Amanhã";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
}

/** Número no formato brasileiro, com no máximo `decimals` casas. */
export const fmt = (n: number, decimals = 1) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: decimals, minimumFractionDigits: 0 });

/** Lê "1,5" ou "1.5"; devolve null se não for um número positivo. */
export function parseQuantity(text: string): number | null {
  const n = Number(text.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const entryNutrients = (e: Pick<DiaryEntry, "grams" | "snapshot">): Nutrients =>
  scaleNutrients(e.snapshot.per100g, e.grams);

/** "150 g" ou "2 fatia (60 g)". */
export function quantityLabel(e: Pick<DiaryEntry, "grams" | "serving">): string {
  if (!e.serving) return `${fmt(e.grams)} g`;
  return `${fmt(e.serving.quantity, 2)} ${e.serving.name} (${fmt(e.grams)} g)`;
}
