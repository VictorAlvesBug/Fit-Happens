import { randomUUID } from "node:crypto";
import type { AnyBulkWriteOperation, Db } from "mongodb";
import {
  CSV_COLUMNS,
  CSV_REQUIRED,
  FOOD_EXTRA_COLUMNS,
  FOOD_NUTRIENT_COLUMNS,
  formatBrDate,
  formatDecimal,
  hasMealGoals,
  kcalLooksInconsistent,
  parseBrDate,
  parseCsv,
  parseDecimal,
  parseServings,
  quickKcal,
  toCsv,
  type CsvKind,
  type DayNote,
  type DiaryEntry,
  type Food,
  type ImportDecision,
  type ImportPreview,
  type ImportResult,
  type ImportRow,
  type MealSlot,
  type Nutrients,
  type RecipeIngredient,
  type ResolvedRecipe,
  type Serving,
  WEIGHT_MAX,
  WEIGHT_MIN,
} from "@fit-happens/shared";
import { noteId, quickFields } from "./diary.ts";
import { normalize, searchFoods, visibleTo } from "./foods.ts";
import { HttpError } from "./http.ts";
import { collections } from "./mongodb.ts";
import { freeName } from "./names.ts";
import { createRecipe, listRecipes } from "./recipes.ts";
import { newFood } from "./schemas.ts";
import { updateSettings } from "./settings.ts";
import { getUser } from "./users.ts";

/**
 * Importação de CSV (Ajustes > Importar dados). Cada tipo de arquivo passa por
 * uma análise (que vira a prévia "Conferir importação") e, confirmada, grava só
 * as linhas sem erro. Formato dos arquivos: packages/shared/src/csv.ts.
 */

export interface ImportInput {
  kind: CsvKind;
  csv: string;
  /** true: só a prévia, nada é gravado. */
  dryRun: boolean;
  /** Respostas dos avisos que pedem decisão (id da decisão → opção). */
  choices?: Record<string, string>;
}

const MAX_ROWS = 20000;
const MAX_OK_ROWS_IN_PREVIEW = 300;

/** Linha do arquivo com acesso às colunas pelo nome normalizado. */
interface Line {
  line: number;
  cells: string[];
  get: (column: string) => string;
}

/** Linha em análise: mensagens de erro e de aviso. */
class Checked {
  errors: string[] = [];
  warnings: string[] = [];
  constructor(
    readonly src: Line,
    public label: string,
  ) {}
  get ok() {
    return this.errors.length === 0;
  }
  toRow(): ImportRow {
    const status = this.errors.length ? "error" : this.warnings.length ? "warning" : "ok";
    return { line: this.src.line, status, label: this.label, messages: [...this.errors, ...this.warnings] };
  }
}

interface Analysis {
  checked: Checked[];
  decisions: ImportDecision[];
  summary: string;
  /** Grava o que a análise aprovou. */
  commit: () => Promise<Omit<ImportResult, "kind" | "imported">>;
}

const KIND_LABEL: Record<CsvKind, string> = { foods: "alimentos", recipes: "receitas", entries: "lançamentos", body: "peso" };

function readLines(kind: CsvKind, text: string): { lines: Line[]; header: string[]; rawHeader: string[]; ignored: string[] } {
  // Caractere de substituição: o arquivo foi salvo em outra codificação (ex.: "CSV" do Excel em ANSI).
  if (text.includes("\uFFFD")) {
    throw new HttpError(400, "O arquivo não está em UTF-8 (acentos aparecem estragados). Salve de novo como \"CSV UTF-8\" e importe.");
  }
  const parsed = parseCsv(text);
  if (!parsed.header.length) throw new HttpError(400, "O arquivo está vazio.");
  const missing = CSV_REQUIRED[kind].filter((c) => !parsed.header.includes(c));
  if (missing.length) {
    throw new HttpError(
      400,
      `Este arquivo não parece ser de ${KIND_LABEL[kind]}: faltam as colunas ${missing.join(", ")}. Baixe o template para ver o formato (${CSV_COLUMNS[kind].join(";")}).`,
    );
  }
  if (!parsed.rows.length) throw new HttpError(400, "O arquivo só tem o cabeçalho, nenhuma linha para importar.");
  if (parsed.rows.length > MAX_ROWS) throw new HttpError(400, `O arquivo tem ${parsed.rows.length} linhas; o máximo é ${MAX_ROWS}. Divida em arquivos menores.`);
  const known = new Set([...CSV_COLUMNS[kind], ...(kind === "foods" ? FOOD_EXTRA_COLUMNS.map((c) => c.column) : [])]);
  const index = new Map<string, number>();
  parsed.header.forEach((h, i) => {
    if (!index.has(h)) index.set(h, i);
  });
  const lines = parsed.rows.map((r) => ({
    line: r.line,
    cells: r.cells,
    get: (column: string) => {
      const i = index.get(column);
      return i == null ? "" : (r.cells[i] ?? "").trim();
    },
  }));
  const ignored = parsed.rawHeader.filter((raw, i) => raw && !known.has(parsed.header[i]!));
  return { lines, header: parsed.header, rawHeader: parsed.rawHeader, ignored };
}

/** Número de uma coluna: null se vazia; registra erro se inválido ou negativo. */
function num(row: Checked, column: string, opts: { max?: number; label?: string } = {}): number | null {
  const raw = row.src.get(column);
  const value = parseDecimal(raw);
  if (value == null) return null;
  if (Number.isNaN(value)) {
    row.errors.push(`Valor inválido em ${opts.label ?? column}: "${raw}"`);
    return null;
  }
  if (value < 0) {
    row.errors.push(`${opts.label ?? column} não pode ser negativo`);
    return null;
  }
  if (opts.max != null && value > opts.max) {
    row.errors.push(`${opts.label ?? column} acima do máximo (${formatDecimal(opts.max)})`);
    return null;
  }
  return value;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

// ----- Alimentos -----

async function analyzeFoods(db: Db, userId: string, lines: Line[], header: string[]): Promise<Analysis> {
  const mine = await collections(db).foods.find({ ownerId: userId }, { projection: { name: 1, brand: 1, barcode: 1 } }).toArray();
  const key = (name: string, brand?: string | null) => `${normalize(name)}|${normalize(brand ?? "")}`;
  const existing = new Set(mine.map((f) => key(f.name, f.brand)));
  const existingBarcodes = new Set(mine.map((f) => f.barcode).filter(Boolean));
  const seen = new Map<string, number>();
  const columns = [...FOOD_NUTRIENT_COLUMNS, ...FOOD_EXTRA_COLUMNS].filter((c) => header.includes(c.column));
  const foods: { row: Checked; food: Food }[] = [];

  const checked = lines.map((src) => {
    const name = src.get("nome");
    const brand = src.get("marca");
    const row = new Checked(src, brand ? `${name || "Sem nome"} (${brand})` : name || "Sem nome");
    if (!name) row.errors.push("Sem nome");
    if (name.length > 120) row.errors.push("Nome com mais de 120 letras");
    if (brand.length > 60) row.errors.push("Marca com mais de 60 letras");
    const per100g: Record<string, number | null> = {};
    for (const { column, key: k } of columns) {
      const max = column.endsWith("_mg") ? 100000 : column === "kcal" ? 1000 : 100;
      per100g[k] = num(row, column, { max });
    }
    for (const required of ["kcal", "carb", "gord", "prot"]) {
      if (row.src.get(required) === "") row.errors.push(`Sem ${required}`);
    }
    per100g.fiber ??= null;
    const barcode = src.get("codigo_barras").replace(/\s/g, "");
    if (barcode && !/^\d{8,14}$/.test(barcode)) row.errors.push(`Código de barras inválido: "${barcode}" (de 8 a 14 dígitos)`);
    let servings: Serving[] = [];
    try {
      servings = parseServings(src.get("porcoes"));
      if (new Set(servings.map((s) => normalize(s.name))).size !== servings.length) row.errors.push("Porções com nome repetido");
      if (servings.length > 20) row.errors.push("Mais de 20 porções");
      if (servings.some((s) => s.grams > 10000)) row.errors.push("Porção acima de 10.000 g");
    } catch (e) {
      row.errors.push((e as Error).message);
    }
    if (!row.ok) return row;

    const nutrients = per100g as unknown as Nutrients;
    // Mesma validação do cadastro manual (rede de segurança).
    const parsed = newFood.safeParse({ name, ...(brand ? { brand } : {}), ...(barcode ? { barcode } : {}), per100g: nutrients, servings });
    if (!parsed.success) {
      row.errors.push(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return row;
    }
    if (kcalLooksInconsistent(nutrients)) {
      const est = 4 * nutrients.protein + 9 * nutrients.fat + 4 * (nutrients.carbsTotal - (nutrients.fiber ?? 0)) + 2 * (nutrients.fiber ?? 0);
      row.warnings.push(`As calorias não batem com os macros (≈ ${formatDecimal(est, 0)} kcal pelos macros). Confira a linha.`);
    }
    const k = key(name, brand);
    if (existing.has(k)) row.warnings.push("Você já tem um alimento com este nome: vai criar outro.");
    else if (seen.has(k)) row.warnings.push(`Repetido no arquivo (linha ${seen.get(k)}): vai criar outro.`);
    seen.set(k, src.line);
    if (barcode && existingBarcodes.has(barcode)) row.warnings.push("Você já tem um alimento com este código de barras.");

    const now = new Date().toISOString();
    foods.push({
      row,
      food: {
        _id: randomUUID(),
        ownerId: userId,
        visibility: "private",
        source: "user",
        imported: true,
        name,
        ...(brand ? { brand } : {}),
        ...(barcode ? { barcode } : {}),
        servings,
        per100g: parsed.data.per100g as Nutrients,
        verified: false,
        createdAt: now,
        updatedAt: now,
      },
    });
    return row;
  });

  return {
    checked,
    decisions: [],
    summary: `Vai criar ${plural(foods.length, "alimento seu", "alimentos seus")}.`,
    commit: async () => {
      // Nome já usado por outro item seu: ganha "(cópia)" em vez de falhar.
      for (const f of foods) {
        f.food.name = await freeName(db, userId, { kind: "food", name: f.food.name, brand: f.food.brand });
        await collections(db).foods.insertOne(f.food);
      }
      return { summary: `${plural(foods.length, "alimento importado", "alimentos importados")}.`, created: { foods: foods.length } };
    },
  };
}

// ----- Receitas -----

const GRAM_UNITS = new Set(["", "g", "gr", "grs", "grama", "gramas"]);
const PORTION_UNITS = new Set(["porcao", "porcoes", "porc", "porcao(oes)", "porção"]);

/** "Fatias" acha a porção "fatia" (e vice-versa). */
function findServing(servings: Serving[], unit: string): Serving | undefined {
  const u = normalize(unit);
  const strip = (s: string) => s.replace(/s$/, "");
  return servings.find((s) => normalize(s.name) === u) ?? servings.find((s) => strip(normalize(s.name)) === strip(u));
}

interface FileRecipe {
  key: string;
  name: string;
  rows: Checked[];
  servings: number;
  cookedWeightG: number | null;
  /** Descritivo da receita (modo de preparo, observações). */
  description: string;
  /** Ingrediente de cada linha (na ordem das linhas). */
  items: { row: Checked; ref: Ref; grams: number; serving?: { name: string; quantity: number } }[];
  failed: boolean;
}

/** Ingrediente achado: um alimento, uma receita já salva ou uma receita deste arquivo. */
type Ref = { kind: "food"; food: Pick<Food, "_id" | "name" | "servings"> } | { kind: "recipe"; recipe: ResolvedRecipe } | { kind: "file"; key: string };

async function analyzeRecipes(db: Db, userId: string, lines: Line[]): Promise<Analysis> {
  const c = collections(db);
  const projection = { name: 1, brand: 1, servings: 1, barcode: 1 } as const;
  const [userFoods, tacoFoods, userRecipes] = await Promise.all([
    c.foods.find({ ownerId: userId }, { projection }).toArray(),
    c.foods.find({ ownerId: null, source: { $in: ["taco", "tbca"] } }, { projection }).toArray(),
    listRecipes(db, userId),
  ]);
  const byName = <T>(list: T[], names: (t: T) => string[]) => {
    const map = new Map<string, T>();
    for (const item of list) for (const n of names(item)) if (!map.has(normalize(n))) map.set(normalize(n), item);
    return map;
  };
  const userFoodByName = byName(userFoods, (f) => (f.brand ? [`${f.name} (${f.brand})`, f.name] : [f.name]));
  const tacoByName = byName(tacoFoods, (f) => [f.name]);
  const userRecipeByName = byName(userRecipes, (r) => [r.name]);
  const barcodes = [...new Set(lines.map((l) => l.get("ingrediente").replace(/\s/g, "")).filter((s) => /^\d{8,14}$/.test(s)))];
  const barcodeFoods = barcodes.length
    ? await c.foods.find({ $and: [{ barcode: { $in: barcodes } }, visibleTo(userId)] }, { projection: { ...projection, ownerId: 1 } }).toArray()
    : [];
  // Do próprio usuário primeiro.
  barcodeFoods.sort((a, b) => (a.ownerId === userId ? 0 : 1) - (b.ownerId === userId ? 0 : 1));
  const foodByBarcode = new Map<string, (typeof barcodeFoods)[number]>();
  for (const f of barcodeFoods) if (f.barcode && !foodByBarcode.has(f.barcode)) foodByBarcode.set(f.barcode, f);

  // Agrupa as linhas pelo nome da receita (na ordem em que aparecem).
  const recipes = new Map<string, FileRecipe>();
  for (const src of lines) {
    const name = src.get("receita");
    const row = new Checked(src, `${name || "Sem receita"}: ${src.get("ingrediente") || "sem ingrediente"}`);
    if (!name) {
      row.errors.push("Sem o nome da receita");
      recipes.set(`#${src.line}`, { key: `#${src.line}`, name: "", rows: [row], servings: 1, cookedWeightG: null, description: "", items: [], failed: true });
      continue;
    }
    const key = normalize(name);
    let r = recipes.get(key);
    if (!r) {
      r = { key, name, rows: [], servings: 1, cookedWeightG: null, description: "", items: [], failed: false };
      recipes.set(key, r);
    }
    r.rows.push(row);
  }

  // Porções e peso pronto: o primeiro valor informado vale para a receita.
  for (const r of recipes.values()) {
    if (!r.name) continue;
    if (r.name.length > 120) r.rows[0]!.errors.push("Nome da receita com mais de 120 letras");
    let servings: number | null = null;
    let weight: number | null = null;
    for (const row of r.rows) {
      const s = num(row, "porcoes", { max: 1000, label: "porcoes" });
      const w = num(row, "peso_pronto_g", { max: 100000, label: "peso_pronto_g" });
      if (s != null && s > 0) {
        if (servings != null && s !== servings) row.warnings.push(`Porções diferentes na mesma receita: vale ${formatDecimal(servings)}.`);
        servings ??= s;
      } else if (s === 0) row.errors.push("porcoes precisa ser maior que zero");
      if (w != null && w > 0) {
        if (weight != null && w !== weight) row.warnings.push(`Peso pronto diferente na mesma receita: vale ${formatDecimal(weight)} g.`);
        weight ??= w;
      }
    }
    // Descritivo: o primeiro preenchido vale para a receita (no template, vai na primeira linha dela).
    for (const row of r.rows) {
      const d = row.src.get("descricao");
      if (!d) continue;
      if (!r.description) r.description = d;
      else if (d !== r.description) row.warnings.push("Descrição diferente na mesma receita: vale a primeira.");
    }
    if (r.description.length > 4000) r.rows[0]!.errors.push("Descrição com mais de 4.000 letras");
    if (servings == null) r.rows[0]!.warnings.push("Sem porções: considera que a receita rende 1 porção.");
    r.servings = servings ?? 1;
    r.cookedWeightG = weight;
    if (r.rows.length > 100) r.rows[0]!.errors.push("Mais de 100 ingredientes na receita");
    if (userRecipeByName.has(r.key)) r.rows[0]!.warnings.push("Você já tem uma receita com este nome: vai criar outra.");
  }

  // Acha cada ingrediente (sem ainda converter a unidade).
  const pending: { r: FileRecipe; row: Checked; ref: Ref; quantity: number; unit: string }[] = [];
  const suggestions = new Map<string, string | null>();
  for (const r of recipes.values()) {
    if (!r.name) continue;
    for (const row of r.rows) {
      const ingredient = row.src.get("ingrediente");
      const quantity = num(row, "quantidade", { max: 100000 });
      if (!ingredient) row.errors.push("Sem ingrediente");
      if (row.src.get("quantidade") === "") row.errors.push("Sem quantidade");
      else if (quantity === 0) row.errors.push("A quantidade precisa ser maior que zero");
      if (!ingredient) continue;
      const code = ingredient.replace(/\s/g, "");
      const n = normalize(ingredient);
      let ref: Ref | null = null;
      const byCode = /^\d{8,14}$/.test(code) ? foodByBarcode.get(code) : undefined;
      if (byCode) ref = { kind: "food", food: byCode };
      else if (userFoodByName.has(n)) ref = { kind: "food", food: userFoodByName.get(n)! };
      else if (recipes.has(n) && n !== r.key) ref = { kind: "file", key: n };
      else if (userRecipeByName.has(n)) ref = { kind: "recipe", recipe: userRecipeByName.get(n)! };
      else if (tacoByName.has(n)) ref = { kind: "food", food: tacoByName.get(n)! };
      if (!ref) {
        if (n === r.key) row.errors.push("Uma receita não pode ter ela mesma como ingrediente");
        else {
          if (!suggestions.has(n)) {
            const found = suggestions.size < 30 ? (await searchFoods(db, userId, ingredient, 1))[0] : undefined;
            suggestions.set(n, found ? found.name : null);
          }
          const hint = suggestions.get(n);
          row.errors.push(`Ingrediente não encontrado: "${ingredient}"${hint ? ` (parecido: "${hint}")` : ""}. Use o nome exato ou o código de barras.`);
        }
        continue;
      }
      if (quantity == null || quantity <= 0) continue;
      pending.push({ r, row, ref, quantity, unit: row.src.get("unidade") });
    }
  }

  // Converte as unidades. Receitas do arquivo usadas como ingrediente em "porção"
  // precisam do peso da porção delas, então são resolvidas na ordem certa.
  const byRecipe = new Map<string, typeof pending>();
  for (const p of pending) byRecipe.set(p.r.key, [...(byRecipe.get(p.r.key) ?? []), p]);
  const state = new Map<string, "visiting" | "done">();
  const servingGrams = (r: FileRecipe) => {
    const raw = r.items.reduce((t, i) => t + i.grams, 0);
    return (r.cookedWeightG ?? raw) / r.servings;
  };
  const resolveRecipe = (r: FileRecipe): void => {
    if (state.get(r.key) === "done") return;
    if (state.get(r.key) === "visiting") {
      r.failed = true;
      r.rows[0]!.errors.push("Receitas que usam uma à outra (ciclo)");
      return;
    }
    state.set(r.key, "visiting");
    for (const p of byRecipe.get(r.key) ?? []) {
      const unit = normalize(p.unit);
      let grams: number | null = null;
      let serving: { name: string; quantity: number } | undefined;
      if (unit === "kg") grams = p.quantity * 1000;
      else if (GRAM_UNITS.has(unit)) grams = p.quantity;
      else if (unit === "ml") {
        grams = p.quantity;
        p.row.warnings.push("ml considerado como g.");
      } else if (p.ref.kind === "food") {
        const s = findServing(p.ref.food.servings ?? [], p.unit);
        if (s) {
          grams = s.grams * p.quantity;
          serving = { name: s.name, quantity: p.quantity };
        } else {
          const names = (p.ref.food.servings ?? []).map((x) => x.name);
          p.row.errors.push(`Unidade "${p.unit}" não existe em ${p.ref.food.name} (use g${names.length ? ` ou ${names.join(", ")}` : ""})`);
        }
      } else if (PORTION_UNITS.has(unit)) {
        let per: number | null = null;
        if (p.ref.kind === "recipe") per = p.ref.recipe.servingGrams;
        else {
          const dep = recipes.get(p.ref.key)!;
          resolveRecipe(dep);
          if (!dep.failed) per = servingGrams(dep);
        }
        if (per != null && per > 0) {
          grams = per * p.quantity;
          serving = { name: "porção", quantity: p.quantity };
        }
      } else {
        p.row.errors.push(`Unidade "${p.unit}" inválida para receita (use g ou porção)`);
      }
      if (grams != null) p.r.items.push({ row: p.row, ref: p.ref, grams: Math.round(grams * 10) / 10, ...(serving ? { serving } : {}) });
    }
    state.set(r.key, "done");
  };
  for (const r of recipes.values()) if (r.name) resolveRecipe(r);

  // Uma linha com erro tira a receita inteira; e também as que dependem dela.
  const deps = (r: FileRecipe) => r.items.filter((i) => i.ref.kind === "file").map((i) => (i.ref as { key: string }).key);
  for (const r of recipes.values()) if (r.rows.some((row) => !row.ok) || r.items.length === 0) r.failed = true;
  // Receitas do arquivo que usam uma à outra (direta ou indiretamente).
  for (const r of recipes.values()) {
    if (r.failed || !r.name) continue;
    const seen = new Set<string>();
    const stack = deps(r);
    while (stack.length) {
      const k = stack.pop()!;
      if (k === r.key) {
        r.failed = true;
        r.rows[0]!.errors.push("Receitas que usam uma à outra (ciclo)");
        break;
      }
      if (seen.has(k)) continue;
      seen.add(k);
      stack.push(...deps(recipes.get(k)!));
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const r of recipes.values()) {
      if (r.failed) continue;
      const bad = deps(r).find((k) => recipes.get(k)?.failed);
      if (bad) {
        r.failed = true;
        r.rows[0]!.errors.push(`Usa a receita "${recipes.get(bad)!.name}", que tem erro`);
        changed = true;
      }
    }
  }
  for (const r of recipes.values()) {
    if (!r.failed || !r.name) continue;
    const firstBad = r.rows.find((row) => !row.ok);
    for (const row of r.rows) {
      if (row.ok) row.errors.push(firstBad ? `A receita "${r.name}" fica de fora por causa da linha ${firstBad.src.line}` : `A receita "${r.name}" fica de fora`);
    }
  }

  const good = [...recipes.values()].filter((r) => r.name && !r.failed);
  return {
    checked: [...recipes.values()].flatMap((r) => r.rows),
    decisions: [],
    summary: `Vai criar ${plural(good.length, "receita", "receitas")}.`,
    commit: async () => {
      // Dependências primeiro, para as receitas do arquivo usadas como ingrediente já existirem.
      const created = new Map<string, string>();
      const order: FileRecipe[] = [];
      const visit = (r: FileRecipe) => {
        if (order.includes(r)) return;
        for (const k of deps(r)) visit(recipes.get(k)!);
        order.push(r);
      };
      good.forEach(visit);
      for (const r of order) {
        const ingredients: RecipeIngredient[] = r.items.map((i) => ({
          type: i.ref.kind === "food" ? "food" : "recipe",
          refId: i.ref.kind === "food" ? i.ref.food._id : i.ref.kind === "recipe" ? i.ref.recipe._id : created.get(i.ref.key)!,
          grams: i.grams,
          ...(i.serving ? { serving: i.serving } : {}),
        }));
        const recipe = await createRecipe(db, userId, {
          name: r.name,
          servings: r.servings,
          cookedWeightG: r.cookedWeightG,
          ...(r.description ? { description: r.description } : {}),
          ingredients,
        }, {}, true);
        created.set(r.key, recipe._id);
      }
      return { summary: `${plural(order.length, "receita importada", "receitas importadas")}.`, created: { recipes: order.length } };
    },
  };
}

// ----- Lançamentos -----

interface EntryLine {
  row: Checked;
  date: string;
  mealKey: string;
  mealName: string;
  food: string;
  quantity: string;
  unit: string;
  kcal: number | null;
  carbs: number | null;
  fat: number | null;
  protein: number | null;
  /** Anotação do lançamento (vai na nota do dia, embaixo do alimento). */
  annotation: string;
}

/** Texto de um alimento na nota do dia: "Arroz · 150 g · 192 kcal · C 42,2 · G 0,3 · P 3,8". */
function noteLine(e: EntryLine): string {
  const parts = [e.food];
  if (e.quantity || e.unit) parts.push(`${e.quantity}${e.quantity && e.unit ? " " : ""}${e.unit}`);
  const hasMacros = e.carbs != null || e.fat != null || e.protein != null;
  const kcal = e.kcal ?? (hasMacros ? quickKcal({ carbs: e.carbs ?? 0, fat: e.fat ?? 0, protein: e.protein ?? 0, alcohol: 0 }) : null);
  if (kcal != null) parts.push(`${formatDecimal(kcal, 0)} kcal`);
  if (e.carbs != null) parts.push(`C ${formatDecimal(e.carbs, 1)}`);
  if (e.fat != null) parts.push(`G ${formatDecimal(e.fat, 1)}`);
  if (e.protein != null) parts.push(`P ${formatDecimal(e.protein, 1)}`);
  const note = e.annotation ? e.annotation.split(/\r?\n/).map((l) => `  ${l.trim()}`).filter((l) => l.trim()).join("\n") : "";
  return `- ${parts.join(" · ")}${note ? `\n${note}` : ""}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

async function analyzeEntries(db: Db, userId: string, lines: Line[], choices: Record<string, string>): Promise<Analysis> {
  const user = await getUser(db, userId);
  if (!user) throw new HttpError(401, "Usuário não encontrado");
  const slots = [...user.settings.mealSlots].sort((a, b) => a.order - b.order);
  const slotByName = new Map(slots.map((s) => [normalize(s.name), s]));

  const parsed: EntryLine[] = [];
  const checked = lines.map((src) => {
    const food = src.get("alimento");
    const row = new Checked(src, food || "Sem alimento");
    const date = parseBrDate(src.get("data"));
    if (!src.get("data")) row.errors.push("Sem data");
    else if (!date) row.errors.push(`Data inválida: ${src.get("data")}`);
    const mealName = src.get("refeicao");
    if (!mealName) row.errors.push("Sem refeição");
    else if (mealName.length > 60) row.errors.push("Nome da refeição com mais de 60 letras");
    if (!food) row.errors.push("Sem alimento");
    if (src.get("anotacao").length > 1000) row.errors.push("Anotação com mais de 1.000 letras");
    const kcal = num(row, "kcal", { max: 20000 });
    const carbs = num(row, "carb", { max: 2000 });
    const fat = num(row, "gord", { max: 2000 });
    const protein = num(row, "prot", { max: 2000 });
    if (!row.ok) return row;
    if (carbs == null && fat == null && protein == null) {
      row.warnings.push(
        kcal == null
          ? "Sem calorias nem macros: entra só na nota do dia."
          : "Sem macros, só calorias: entra só na nota do dia (a adição rápida soma só os macros).",
      );
    }
    row.label = `${formatBrDate(date!)} · ${mealName} · ${food}`;
    parsed.push({
      row,
      date: date!,
      mealKey: normalize(mealName),
      mealName,
      food,
      quantity: src.get("quantidade"),
      unit: src.get("unidade"),
      kcal,
      carbs,
      fat,
      protein,
      annotation: src.get("anotacao"),
    });
    return row;
  });

  // Refeições que não existem: criar ou usar outra (decisão na prévia).
  const decisions: ImportDecision[] = [];
  const target = new Map<string, { slot: MealSlot } | { create: string }>();
  for (const e of parsed) {
    if (target.has(e.mealKey)) continue;
    const slot = slotByName.get(e.mealKey);
    if (slot) {
      target.set(e.mealKey, { slot });
      continue;
    }
    const id = `meal:${e.mealKey}`;
    const lineNumbers = parsed.filter((p) => p.mealKey === e.mealKey).map((p) => p.row.src.line);
    decisions.push({
      id,
      title: `Refeição "${e.mealName}" não existe`,
      message: "Escolha onde esses lançamentos entram:",
      lines: lineNumbers,
      options: [{ value: "create", label: `Criar "${e.mealName}"` }, ...slots.map((s) => ({ value: s.id, label: `Usar ${s.name}` }))],
      default: "create",
    });
    const choice = choices[id] ?? "create";
    const chosen = slots.find((s) => s.id === choice);
    target.set(e.mealKey, chosen ? { slot: chosen } : { create: e.mealName });
    const first = parsed.find((p) => p.mealKey === e.mealKey)!;
    first.row.warnings.push(chosen ? `Refeição "${e.mealName}" não existe: entra em ${chosen.name}.` : `Refeição "${e.mealName}" não existe: vai ser criada.`);
  }
  const creates = [...new Set([...target.values()].flatMap((t) => ("create" in t ? [t.create] : [])))];
  if (slots.length + creates.length > 12) {
    throw new HttpError(400, `O arquivo tem refeições demais (${slots.length + creates.length}); o máximo é 12. Escolha usar refeições que já existem.`);
  }

  // Agrupa por dia e refeição (refeições com o mesmo destino se juntam).
  const groupKey = (e: EntryLine) => {
    const t = target.get(e.mealKey)!;
    return `${e.date}|${"slot" in t ? t.slot.id : `new:${normalize(t.create)}`}`;
  };
  const groups = new Map<string, { date: string; slotId: string | null; createName: string | null; name: string; order: number; lines: EntryLine[] }>();
  for (const e of parsed) {
    const k = groupKey(e);
    if (!groups.has(k)) {
      const t = target.get(e.mealKey)!;
      groups.set(k, {
        date: e.date,
        slotId: "slot" in t ? t.slot.id : null,
        createName: "create" in t ? t.create : null,
        name: "slot" in t ? t.slot.name : t.create,
        order: "slot" in t ? t.slot.order : slots.length + creates.indexOf(t.create),
        lines: [],
      });
    }
    groups.get(k)!.lines.push(e);
  }
  const sorted = [...groups.values()].sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  const blockOf = (g: (typeof sorted)[number]) => [`${g.name} (importado)`, ...g.lines.map(noteLine)].join("\n");

  // Avisos: dia/refeição que já tem lançamentos e lista que já está na nota.
  const dates = [...new Set(sorted.map((g) => g.date))];
  const c = collections(db);
  const [counts, notes] = await Promise.all([
    c.diaryEntries
      .aggregate<{ _id: { date: string; meal: string }; n: number }>([
        { $match: { ownerId: userId, date: { $in: dates } } },
        { $group: { _id: { date: "$date", meal: "$mealSlotId" }, n: { $sum: 1 } } },
      ])
      .toArray(),
    c.dayNotes.find({ ownerId: userId, date: { $in: dates } }).toArray(),
  ]);
  const countOf = new Map(counts.map((r) => [`${r._id.date}|${r._id.meal}`, r.n]));
  const noteOf = new Map(notes.map((n) => [n.date, n.text]));
  for (const g of sorted) {
    const first = g.lines[0]!.row;
    const n = g.slotId ? (countOf.get(`${g.date}|${g.slotId}`) ?? 0) : 0;
    if (n > 0) first.warnings.push(`${formatBrDate(g.date)} já tem ${plural(n, "item", "itens")} no ${g.name}. A adição rápida entra junto, sem apagar nada.`);
    if (noteOf.get(g.date)?.includes(blockOf(g))) first.warnings.push(`A nota de ${formatBrDate(g.date)} já tem esta lista (importado antes?). Vai entrar de novo.`);
  }

  const withMacros = sorted.filter((g) => g.lines.some((e) => e.carbs || e.fat || e.protein));
  return {
    checked,
    decisions,
    summary: `Vai criar ${plural(withMacros.length, "adição rápida", "adições rápidas")} (uma por refeição) e a lista de alimentos na nota de ${plural(dates.length, "dia", "dias")}.`,
    commit: async () => {
      // Refeições novas (com meta zero quando as refeições têm meta, para a soma continuar fechando).
      const createdIds = new Map<string, string>();
      if (creates.length) {
        const fresh = await getUser(db, userId);
        const current = fresh!.settings.mealSlots;
        const withGoals = hasMealGoals(current);
        const added = creates.map((name, i) => {
          const id = `m${Date.now().toString(36)}${i}`;
          createdIds.set(normalize(name), id);
          return { id, name, order: current.length + i, ...(withGoals ? { goals: { kcal: 0, carbs: 0, fat: 0, protein: 0 } } : {}) };
        });
        await updateSettings(db, userId, { mealSlots: [...current, ...added] });
      }
      const now = Date.now();
      const entries: DiaryEntry[] = [];
      for (const g of withMacros) {
        const macros = {
          carbs: round1(g.lines.reduce((t, e) => t + (e.carbs ?? 0), 0)),
          fat: round1(g.lines.reduce((t, e) => t + (e.fat ?? 0), 0)),
          protein: round1(g.lines.reduce((t, e) => t + (e.protein ?? 0), 0)),
          alcohol: 0,
        };
        entries.push({
          _id: randomUUID(),
          ownerId: userId,
          date: g.date,
          mealSlotId: g.slotId ?? createdIds.get(normalize(g.createName!))!,
          ...quickFields(`Importado · ${plural(g.lines.length, "item", "itens")}`, macros),
          createdAt: new Date(now + entries.length).toISOString(),
        });
      }
      if (entries.length) await c.diaryEntries.insertMany(entries);
      // Nota do dia: a lista de cada refeição vai no fim do que já estava escrito.
      const ops: AnyBulkWriteOperation<DayNote>[] = dates.map((date) => {
        const blocks = sorted.filter((g) => g.date === date).map(blockOf);
        const text = [noteOf.get(date)?.trim(), ...blocks].filter(Boolean).join("\n\n");
        const _id = noteId(userId, date);
        return { replaceOne: { filter: { _id }, replacement: { _id, ownerId: userId, date, text, updatedAt: new Date().toISOString() }, upsert: true } };
      });
      if (ops.length) await c.dayNotes.bulkWrite(ops);
      return {
        summary: `${plural(parsed.length, "linha importada", "linhas importadas")}: ${plural(entries.length, "adição rápida", "adições rápidas")} e ${plural(dates.length, "nota do dia", "notas do dia")}.`,
        created: { entries: entries.length, notes: dates.length, meals: creates.length },
      };
    },
  };
}

// ----- Peso -----

/** Um registro de peso por dia. Dias que já têm registro no app não são sobrescritos. */
async function analyzeBody(db: Db, userId: string, lines: Line[]): Promise<Analysis> {
  const c = collections(db);
  const existing = new Set((await c.bodyLogs.find({ ownerId: userId }, { projection: { date: 1 } }).toArray()).map((l) => l.date));
  const seen = new Set<string>();
  const parsed: { date: string; weightKg: number; note: string }[] = [];
  const checked = lines.map((src) => {
    const row = new Checked(src, src.get("data") || "Sem data");
    const date = parseBrDate(src.get("data"));
    if (!src.get("data")) row.errors.push("Sem data");
    else if (!date) row.errors.push(`Data inválida: ${src.get("data")}`);
    const weight = num(row, "peso", { label: "Peso" });
    if (src.get("peso") === "") row.errors.push("Sem peso");
    else if (weight != null && (weight < WEIGHT_MIN || weight > WEIGHT_MAX)) row.errors.push(`Peso fora do intervalo (${WEIGHT_MIN} a ${WEIGHT_MAX} kg)`);
    const note = src.get("anotacao");
    if (note.length > 2000) row.errors.push("Anotação com mais de 2.000 letras");
    if (date) {
      row.label = `${formatBrDate(date)}${weight != null ? ` · ${formatDecimal(weight, 1)} kg` : ""}`;
      if (existing.has(date)) row.errors.push("Já existe um registro de peso neste dia");
      else if (seen.has(date)) row.errors.push("Data repetida no arquivo");
    }
    if (!row.ok) return row;
    seen.add(date!);
    parsed.push({ date: date!, weightKg: weight!, note });
    return row;
  });
  return {
    checked,
    decisions: [],
    summary: parsed.length ? `Vai criar ${plural(parsed.length, "registro de peso", "registros de peso")}.` : "Nenhum registro de peso para criar.",
    commit: async () => {
      const now = new Date().toISOString();
      if (parsed.length) {
        await c.bodyLogs.insertMany(
          parsed.map((p) => ({
            _id: randomUUID(),
            ownerId: userId,
            date: p.date,
            weightKg: p.weightKg,
            exam: "weight" as const,
            photos: [],
            ...(p.note ? { note: p.note } : {}),
            createdAt: now,
            updatedAt: now,
          })),
        );
      }
      return { summary: `${plural(parsed.length, "registro de peso importado", "registros de peso importados")}.`, created: { body: parsed.length } };
    },
  };
}

// ----- Prévia e gravação -----

export async function importCsv(db: Db, userId: string, input: ImportInput): Promise<{ preview: ImportPreview; result?: ImportResult }> {
  const { lines, header, rawHeader, ignored } = readLines(input.kind, input.csv);
  const analysis =
    input.kind === "foods"
      ? await analyzeFoods(db, userId, lines, header)
      : input.kind === "recipes"
        ? await analyzeRecipes(db, userId, lines)
        : input.kind === "body"
          ? await analyzeBody(db, userId, lines)
          : await analyzeEntries(db, userId, lines, input.choices ?? {});

  const rows = analysis.checked.map((c) => c.toRow()).sort((a, b) => a.line - b.line);
  const counts = { ok: 0, warning: 0, error: 0 };
  for (const r of rows) counts[r.status]++;
  const okShown = rows.filter((r) => r.status === "ok").slice(0, MAX_OK_ROWS_IN_PREVIEW);
  const errors = analysis.checked.filter((c) => !c.ok).sort((a, b) => a.src.line - b.src.line);
  const preview: ImportPreview = {
    kind: input.kind,
    totalRows: rows.length,
    counts,
    rows: rows.filter((r) => r.status !== "ok" || okShown.includes(r)),
    truncated: counts.ok > okShown.length,
    decisions: analysis.decisions,
    ignoredColumns: ignored,
    summary: analysis.summary,
    importable: counts.ok + counts.warning,
    errorCsv: errors.length ? toCsv([[...rawHeader, "erro"], ...errors.map((e) => [...rawHeader.map((_, i) => e.src.cells[i] ?? ""), e.errors.join(" | ")])]) : null,
  };
  if (input.dryRun) return { preview };
  if (preview.importable === 0) throw new HttpError(400, "Nenhuma linha sem erro para importar.");
  const done = await analysis.commit();
  return { preview, result: { kind: input.kind, imported: preview.importable, ...done } };
}
