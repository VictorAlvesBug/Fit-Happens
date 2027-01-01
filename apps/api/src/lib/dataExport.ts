import type { Db } from "mongodb";
import {
  CSV_COLUMNS,
  CSV_FILENAMES,
  FOOD_EXTRA_COLUMNS,
  FOOD_NUTRIENT_COLUMNS,
  formatBrDate,
  formatServings,
  scaleNutrients,
  toCsv,
  type CsvKind,
  type Food,
} from "@fit-happens/shared";
import { visibleTo } from "./foods.ts";
import { collections } from "./mongodb.ts";
import { listRecipes } from "./recipes.ts";
import { getUser } from "./users.ts";

/**
 * "Exportar tudo": alimentos próprios, receitas e lançamentos, nos mesmos
 * formatos da importação (packages/shared/src/csv.ts). No export os lançamentos
 * saem um por linha, com calorias e macros calculados pela quantidade.
 */

export interface ExportFile {
  kind: CsvKind;
  filename: string;
  /** Linhas de dados (sem o cabeçalho). */
  rows: number;
  csv: string;
}

const NUTRIENT_COLUMNS = [...FOOD_NUTRIENT_COLUMNS, ...FOOD_EXTRA_COLUMNS];

async function exportFoods(db: Db, userId: string): Promise<ExportFile> {
  const foods = (await collections(db).foods.find({ ownerId: userId, hidden: { $ne: true } }).toArray()).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const header = [...CSV_COLUMNS.foods, ...FOOD_EXTRA_COLUMNS.map((c) => c.column)];
  const rows = foods.map((f) => {
    const values = new Map<string, string | number | null | undefined>([
      ["nome", f.name],
      ["marca", f.brand],
      ["codigo_barras", f.barcode],
      ["porcoes", formatServings(f.servings ?? [])],
      ...NUTRIENT_COLUMNS.map((c) => [c.column, f.per100g[c.key] as number | null | undefined] as const),
    ]);
    return header.map((h) => values.get(h));
  });
  return { kind: "foods", filename: CSV_FILENAMES.foods, rows: rows.length, csv: toCsv([header, ...rows]) };
}

async function exportRecipes(db: Db, userId: string): Promise<ExportFile> {
  const recipes = await listRecipes(db, userId);
  const foodIds = [...new Set(recipes.flatMap((r) => r.ingredients.filter((i) => i.type === "food").map((i) => i.refId)))];
  const foods = foodIds.length ? await collections(db).foods.find({ $and: [{ _id: { $in: foodIds } }, visibleTo(userId)] }).toArray() : [];
  const foodById = new Map(foods.map((f) => [f._id, f]));
  const recipeById = new Map(recipes.map((r) => [r._id, r]));
  /** Como a importação acha o ingrediente: nome (com a marca nos alimentos do usuário) ou o código de barras. */
  const foodRef = (f: Food) => {
    if (f.ownerId === userId) return f.brand ? `${f.name} (${f.brand})` : f.name;
    if (f.ownerId === null && f.source === "taco") return f.name;
    return f.barcode ?? f.name;
  };
  const rows: (string | number | null)[][] = [];
  for (const r of recipes) {
    const cooked = r.cookedWeightG ?? null;
    let firstRow = true; // a descrição vai só na primeira linha de cada receita
    for (const i of r.ingredients) {
      if (i.missing) continue;
      let name: string;
      let servingGrams: number | null = null;
      if (i.type === "food") {
        const food = foodById.get(i.refId);
        if (!food) continue;
        name = foodRef(food);
        servingGrams = i.serving ? (food.servings.find((s) => s.name === i.serving!.name)?.grams ?? null) : null;
      } else {
        const nested = recipeById.get(i.refId);
        if (!nested) continue;
        name = nested.name;
        servingGrams = i.serving ? nested.servingGrams : null;
      }
      // A porção só vale se ainda corresponde aos gramas lançados; senão, vai em gramas.
      const useServing = i.serving && servingGrams && Math.abs(servingGrams * i.serving.quantity - i.grams) < 0.5;
      rows.push([
        r.name,
        r.servings,
        cooked,
        name,
        useServing ? i.serving!.quantity : i.grams,
        useServing ? (i.type === "recipe" ? "porção" : i.serving!.name) : "g",
        firstRow ? (r.description ?? "") : "",
      ]);
      firstRow = false;
    }
  }
  return { kind: "recipes", filename: CSV_FILENAMES.recipes, rows: rows.length, csv: toCsv([CSV_COLUMNS.recipes, ...rows]) };
}

async function exportEntries(db: Db, userId: string): Promise<ExportFile> {
  const user = await getUser(db, userId);
  const slots = user?.settings.mealSlots ?? [];
  const slotById = new Map(slots.map((s) => [s.id, s]));
  const entries = await collections(db).diaryEntries.find({ ownerId: userId }).sort({ date: 1, createdAt: 1 }).toArray();
  const order = (id: string) => slotById.get(id)?.order ?? 99;
  entries.sort((a, b) => a.date.localeCompare(b.date) || order(a.mealSlotId) - order(b.mealSlotId));
  const rows = entries.map((e) => {
    const n = scaleNutrients(e.snapshot.per100g, e.grams);
    const quantity = e.type === "quick" ? null : e.serving ? e.serving.quantity : e.grams;
    const unit = e.type === "quick" ? null : e.serving ? e.serving.name : "g";
    return [
      formatBrDate(e.date),
      slotById.get(e.mealSlotId)?.name ?? e.mealSlotId,
      e.snapshot.name,
      quantity,
      unit,
      Math.round(n.kcal),
      Math.round(n.carbsTotal * 10) / 10,
      Math.round(n.fat * 10) / 10,
      Math.round(n.protein * 10) / 10,
      "", // anotacao: o diário guarda uma nota por dia, não por lançamento
    ];
  });
  return { kind: "entries", filename: CSV_FILENAMES.entries, rows: rows.length, csv: toCsv([CSV_COLUMNS.entries, ...rows]) };
}

async function exportBody(db: Db, userId: string): Promise<ExportFile> {
  const logs = await collections(db).bodyLogs.find({ ownerId: userId }).sort({ date: 1 }).toArray();
  const rows = logs.map((l) => [formatBrDate(l.date), l.weightKg, l.note ?? ""]);
  return { kind: "body", filename: CSV_FILENAMES.body, rows: rows.length, csv: toCsv([CSV_COLUMNS.body, ...rows]) };
}

export async function exportAll(db: Db, userId: string): Promise<ExportFile[]> {
  return Promise.all([exportFoods(db, userId), exportRecipes(db, userId), exportEntries(db, userId), exportBody(db, userId)]);
}
