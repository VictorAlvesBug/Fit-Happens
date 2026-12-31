import { scaleNutrients, type DiaryEntry, type Food, type Nutrients, type ResolvedRecipe } from "@fit-happens/shared";
import { fmt } from "./format";
import { NUTRIENT_TABLE } from "./items";

/**
 * Divergências entre um lançamento e o original salvo (receita ou alimento), para o link
 * "Ver divergências" da tarja. Só compara conteúdo de agora: quem mudou por último não importa.
 * Ordem fixa: "Este lançamento" (mine) à esquerda, o original salvo (saved) à direita.
 */
export interface DiffRow {
  key: string;
  label: string;
  mine: string;
  saved: string;
  /** Texto cinza embaixo do nome ("quantidade alterada", "só no lançamento", ...). */
  note?: string;
}
export interface DiffSection {
  title: string;
  rows: DiffRow[];
}
export interface Divergences {
  sections: DiffSection[];
  /** Linhas de "outros nutrientes" (atrás de um sub-link). */
  more: DiffRow[];
  /** Linhas diferentes, incluindo as de "outros nutrientes". */
  count: number;
  moreTitle: string;
}

const DASH = "—";
const MAIN = new Set(["kcal", "carbsTotal", "fat", "protein"]);

/** Mesma tolerância do servidor: 0,5% do maior valor, no mínimo 0,01. */
const sameValue = (a: number, b: number, floor = 0.01) => Math.abs(a - b) <= Math.max(0.005 * Math.max(Math.abs(a), Math.abs(b)), floor);
const sameGrams = (a: number, b: number) => sameValue(a, b, 0.1);

const unitText = (unit: "kcal" | "g" | "mg", v: number, decimals = 1) => `${fmt(v, unit === "kcal" ? 0 : decimals)} ${unit}`;

function nutrientRows(mine: Nutrients, saved: Nutrients, decimals: number, withNotes: { mine: string; saved: string } | null): { main: DiffRow[]; other: DiffRow[] } {
  const main: DiffRow[] = [];
  const other: DiffRow[] = [];
  const a = mine as unknown as Record<string, number | null | undefined>;
  const b = saved as unknown as Record<string, number | null | undefined>;
  for (const f of NUTRIENT_TABLE) {
    const u = typeof a[f.key] === "number" ? (a[f.key] as number) : null;
    const v = typeof b[f.key] === "number" ? (b[f.key] as number) : null;
    if (u == null && v == null) continue;
    if (sameValue(u ?? 0, v ?? 0)) continue;
    const note = withNotes && (u == null || v == null) ? (u == null ? withNotes.saved : withNotes.mine) : undefined;
    const row: DiffRow = {
      key: f.key,
      label: f.label,
      mine: u == null ? DASH : unitText(f.unit, u, decimals),
      saved: v == null ? DASH : unitText(f.unit, v, decimals),
      ...(note ? { note } : {}),
    };
    (MAIN.has(f.key) ? main : other).push(row);
  }
  return { main, other };
}

/**
 * Receita lançada × receita salva, na escala do prato (as mesmas gramas lançadas nos dois lados):
 * ingredientes, porção e total do prato.
 */
export function recipeDivergences(entry: DiaryEntry, recipe: ResolvedRecipe): Divergences | null {
  const snap = entry.snapshot.recipe;
  if (!snap || snap.totalWeightG <= 0 || recipe.totalWeightG <= 0) return null;
  const mineScale = entry.grams / snap.totalWeightG;
  const savedScale = entry.grams / recipe.totalWeightG;
  const key = (i: { type: string; refId: string }) => `${i.type}:${i.refId}`;
  const mineBy = new Map<string, { name: string; grams: number }>();
  for (const i of snap.ingredients) {
    const cur = mineBy.get(key(i));
    mineBy.set(key(i), { name: i.name, grams: (cur?.grams ?? 0) + i.grams * mineScale });
  }
  const savedBy = new Map<string, { name: string; grams: number }>();
  for (const i of recipe.ingredients) {
    const cur = savedBy.get(key(i));
    savedBy.set(key(i), { name: i.name, grams: (cur?.grams ?? 0) + i.grams * savedScale });
  }
  const g = (n: number) => `${fmt(n, 1)} g`;
  const ingredients: DiffRow[] = [];
  for (const [k, s] of savedBy) {
    const m = mineBy.get(k);
    if (!m) ingredients.push({ key: k, label: s.name, mine: DASH, saved: g(s.grams), note: "só na receita" });
    else if (!sameGrams(m.grams, s.grams)) ingredients.push({ key: k, label: s.name, mine: g(m.grams), saved: g(s.grams), note: "quantidade alterada" });
  }
  for (const [k, m] of mineBy) {
    if (!savedBy.has(k)) ingredients.push({ key: k, label: m.name, mine: g(m.grams), saved: DASH, note: "só no lançamento" });
  }
  const recipeRows: DiffRow[] = [];
  if (!sameGrams(snap.servingGrams, recipe.servingGrams)) recipeRows.push({ key: "serving", label: "Porção", mine: g(snap.servingGrams), saved: g(recipe.servingGrams) });
  const { main, other } = nutrientRows(scaleNutrients(entry.snapshot.per100g, entry.grams), scaleNutrients(recipe.per100g, entry.grams), 1, null);
  const sections: DiffSection[] = [
    { title: `Ingredientes, no seu prato de ${fmt(entry.grams, 1)} g`, rows: ingredients },
    { title: "Receita", rows: recipeRows },
    { title: "Total do prato", rows: main },
  ].filter((s) => s.rows.length > 0);
  const count = sections.reduce((t, s) => t + s.rows.length, 0) + other.length;
  return { sections, more: other, count, moreTitle: "Outros nutrientes" };
}

/** Alimento lançado × alimento salvo: valores por 100 g e o efeito na quantidade lançada. */
export function foodDivergences(entry: DiaryEntry, food: Pick<Food, "per100g">): Divergences {
  const { main, other } = nutrientRows(entry.snapshot.per100g, food.per100g, 1, { mine: "só no lançamento", saved: "só no alimento salvo" });
  const plate = nutrientRows(scaleNutrients(entry.snapshot.per100g, entry.grams), scaleNutrients(food.per100g, entry.grams), 1, null).main.filter((r) => r.key === "kcal");
  const sections: DiffSection[] = [
    { title: "Valores por 100 g", rows: main },
    { title: `Neste lançamento (${fmt(entry.grams, 1)} g)`, rows: plate },
  ].filter((s) => s.rows.length > 0);
  const count = sections.reduce((t, s) => t + s.rows.length, 0) + other.length;
  return { sections, more: other, count, moreTitle: "Outros nutrientes" };
}
