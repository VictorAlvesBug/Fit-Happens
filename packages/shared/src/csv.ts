import type { Nutrients } from "./types.ts";

/**
 * Formato dos arquivos CSV de importação/exportação (Ajustes > Importar dados,
 * Conta > Exportar tudo). Genérico, para quem vem de qualquer app:
 * - UTF-8, com ou sem BOM; separador `;` (vírgula ou tab também são aceitos
 *   quando o cabeçalho não tem `;`);
 * - números com vírgula decimal (ponto também é aceito);
 * - datas dd/MM/aaaa.
 */

export type CsvKind = "foods" | "recipes" | "entries" | "body";

export const CSV_FILENAMES: Record<CsvKind, string> = {
  foods: "alimentos.csv",
  recipes: "receitas.csv",
  entries: "lancamentos.csv",
  body: "peso.csv",
};

/** Nutrientes das colunas de alimentos (valores por 100 g). */
export const FOOD_NUTRIENT_COLUMNS: { column: string; key: keyof Nutrients }[] = [
  { column: "kcal", key: "kcal" },
  { column: "carb", key: "carbsTotal" },
  { column: "gord", key: "fat" },
  { column: "prot", key: "protein" },
  { column: "fibra", key: "fiber" },
  { column: "acucar", key: "sugars" },
  { column: "gord_sat", key: "saturatedFat" },
  { column: "sodio_mg", key: "sodiumMg" },
];

/** Colunas opcionais extras de alimentos (os outros nutrientes controlados). */
export const FOOD_EXTRA_COLUMNS: { column: string; key: keyof Nutrients }[] = [
  { column: "gord_mono", key: "monounsaturatedFat" },
  { column: "gord_poli", key: "polyunsaturatedFat" },
  { column: "gord_trans", key: "transFat" },
  { column: "colesterol_mg", key: "cholesterolMg" },
  { column: "potassio_mg", key: "potassiumMg" },
  { column: "calcio_mg", key: "calciumMg" },
  { column: "ferro_mg", key: "ironMg" },
  { column: "acucar_adic", key: "addedSugars" },
];

export const FOOD_COLUMNS = ["nome", "marca", "codigo_barras", ...FOOD_NUTRIENT_COLUMNS.map((c) => c.column), "porcoes"];
export const RECIPE_COLUMNS = ["receita", "porcoes", "peso_pronto_g", "ingrediente", "quantidade", "unidade", "descricao"];
export const ENTRY_COLUMNS = ["data", "refeicao", "alimento", "quantidade", "unidade", "kcal", "carb", "gord", "prot", "anotacao"];

/** Medidas corporais: só o peso (as fotos e os exames ficam no app). */
export const BODY_COLUMNS = ["data", "peso", "anotacao"];

export const CSV_COLUMNS: Record<CsvKind, string[]> = { foods: FOOD_COLUMNS, recipes: RECIPE_COLUMNS, entries: ENTRY_COLUMNS, body: BODY_COLUMNS };
/** Colunas sem as quais o arquivo não é aceito. */
export const CSV_REQUIRED: Record<CsvKind, string[]> = {
  foods: ["nome", "kcal", "carb", "gord", "prot"],
  recipes: ["receita", "ingrediente", "quantidade"],
  entries: ["data", "refeicao", "alimento"],
  body: ["data", "peso"],
};

/** "Peso Pronto (g)" → "peso_pronto_g": minúsculas, sem acentos, _ no lugar de espaços e símbolos. */
export function normalizeCsvKey(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export interface CsvRow {
  /** Linha do arquivo onde o registro começa (1 = cabeçalho). */
  line: number;
  cells: string[];
}

export interface ParsedCsv {
  separator: string;
  /** Cabeçalho como está no arquivo. */
  rawHeader: string[];
  /** Cabeçalho normalizado (ver normalizeCsvKey). */
  header: string[];
  rows: CsvRow[];
}

function detectSeparator(firstLine: string): string {
  if (firstLine.includes(";")) return ";";
  if (firstLine.includes("\t")) return "\t";
  if (firstLine.includes(",")) return ",";
  return ";";
}

/**
 * Lê um CSV: tira o BOM, aceita CRLF, aspas (com "" dentro) e quebras de linha
 * dentro de aspas. Linhas em branco são ignoradas (mas contam na numeração).
 */
export function parseCsv(text: string): ParsedCsv {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstBreak = src.search(/\r?\n/);
  const separator = detectSeparator(firstBreak < 0 ? src : src.slice(0, firstBreak));
  const records: CsvRow[] = [];
  let cells: string[] = [];
  let cell = "";
  let quoted = false;
  let line = 1;
  let start = 1;
  let i = 0;
  const endRecord = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim() !== "")) records.push({ line: start, cells });
    cells = [];
    cell = "";
  };
  while (i < src.length) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 2;
          continue;
        }
        quoted = false;
      } else {
        if (ch === "\n") line++;
        cell += ch;
      }
      i++;
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === separator) {
      cells.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      endRecord();
      line++;
      start = line;
    } else {
      cell += ch;
    }
    i++;
  }
  if (cell !== "" || cells.length) endRecord();
  const [head, ...rows] = records;
  const rawHeader = (head?.cells ?? []).map((c) => c.trim());
  return {
    separator,
    rawHeader,
    header: rawHeader.map(normalizeCsvKey),
    rows: rows.map((r) => ({ line: r.line, cells: r.cells.map((c) => c.trim()) })),
  };
}

/**
 * Número com vírgula ou ponto decimal ("1,5", "1.5", "1.234,5", "1,234.5").
 * Vazio → null; inválido → NaN.
 */
export function parseDecimal(text: string | undefined): number | null {
  const s = (text ?? "").trim().replace(/\s/g, "");
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let normalized = s;
  if (lastComma >= 0 && lastDot >= 0) {
    // O separador que aparece por último é o decimal; o outro é de milhar.
    normalized = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    normalized = s.replace(",", ".");
  }
  return /^-?\d+(\.\d+)?$|^-?\.\d+$/.test(normalized) ? Number(normalized) : NaN;
}

/** "31/12/2026" (ou "2026-12-31") → "2026-12-31"; data inexistente → null. */
export function parseBrDate(text: string | undefined): string | null {
  const s = (text ?? "").trim();
  let d: number, m: number, y: number;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (br) [d, m, y] = [Number(br[1]), Number(br[2]), Number(br[3])];
  else if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d || y < 1900) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "2026-12-31" → "31/12/2026". */
export function formatBrDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Número com vírgula decimal, sem separador de milhar e sem zeros à direita. */
export function formatDecimal(value: number, decimals = 2): string {
  const f = 10 ** decimals;
  const rounded = Math.round(value * f) / f;
  return String(Object.is(rounded, -0) ? 0 : rounded).replace(".", ",");
}

/** Porções "colher de sopa=15|pote=500" ↔ [{ name, grams }]. Lança Error com a parte inválida. */
export function parseServings(text: string | undefined): { name: string; grams: number }[] {
  const s = (text ?? "").trim();
  if (!s) return [];
  return s.split("|").map((part) => {
    const eq = part.lastIndexOf("=");
    const name = part.slice(0, eq).trim();
    const grams = parseDecimal(part.slice(eq + 1));
    if (eq < 0 || !name || grams == null || !Number.isFinite(grams) || grams <= 0) {
      throw new Error(`Porção inválida: "${part.trim()}" (use nome=gramas, ex.: pote=170)`);
    }
    return { name, grams };
  });
}

export function formatServings(servings: { name: string; grams: number }[]): string {
  return servings.map((s) => `${s.name.replace(/[|=]/g, " ")}=${formatDecimal(s.grams)}`).join("|");
}

type Cell = string | number | null | undefined;

function csvCell(value: Cell): string {
  if (value == null) return "";
  const s = typeof value === "number" ? formatDecimal(value) : value;
  return /[;"\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Monta o CSV (com BOM, para o Excel reconhecer o UTF-8; separador `;`; CRLF). */
export function toCsv(rows: Cell[][], bom = true): string {
  return (bom ? "﻿" : "") + rows.map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n";
}

/** Template de cada arquivo: cabeçalho e linhas de exemplo. `today` (YYYY-MM-DD) vai nas datas do exemplo. */
export function csvTemplate(kind: CsvKind, today = new Date().toISOString().slice(0, 10)): string {
  const date = formatBrDate(today);
  const examples: Record<CsvKind, Cell[][]> = {
    foods: [
      ["Pão de queijo caseiro", "", "", 330, 38, 16, 7.5, 1.2, 0.8, 6, 450, "unidade=25|porção=100"],
      ["Iogurte natural integral", "Marca do mercado", "", 61, 4.7, 3.2, 3.5, 0, 4.7, 2, 50, "pote=170|colher de sopa=15"],
    ],
    recipes: [
      ["Arroz com feijão", 4, 800, "Arroz, tipo 1, cozido", 300, "g", "Cozinhar o feijão com louro. Rende 4 pratos."],
      ["Arroz com feijão", 4, 800, "Feijão, carioca, cozido", 200, "g", ""],
    ],
    entries: [
      [date, "Almoço", "Arroz, tipo 1, cozido", 150, "g", 192, 42.2, 0.3, 3.8, ""],
      [date, "Almoço", "Ovo frito", 1, "unidade", 120, 0.6, 9.3, 8.2, "Fritei com pouco óleo"],
    ],
    body: [
      [date, 70.5, "Em jejum"],
      ["01/12/2026", 71.2, ""],
    ],
  };
  return toCsv([CSV_COLUMNS[kind], ...examples[kind]]);
}

// ----- Respostas da importação (API ↔ app) -----

export type ImportRowStatus = "ok" | "warning" | "error";

/** Uma linha do arquivo (ou um grupo de linhas, como uma receita) e o que a importação achou dela. */
export interface ImportRow {
  line: number;
  status: ImportRowStatus;
  /** O que a linha é, em poucas palavras (ex.: nome do alimento). */
  label: string;
  messages: string[];
}

/** Aviso que pede uma decisão antes de gravar (ex.: refeição que não existe). */
export interface ImportDecision {
  id: string;
  title: string;
  message: string;
  lines: number[];
  options: { value: string; label: string }[];
  /** Opção usada se o app não mandar outra em `choices`. */
  default: string;
}

export interface ImportPreview {
  kind: CsvKind;
  /** Linhas com dados no arquivo (sem o cabeçalho e as em branco). */
  totalRows: number;
  counts: Record<ImportRowStatus, number>;
  /** Linhas com aviso e com erro (todas) e prontas (até 300; ver `truncated`). */
  rows: ImportRow[];
  truncated: boolean;
  decisions: ImportDecision[];
  /** Colunas do arquivo que a importação não usa. */
  ignoredColumns: string[];
  /** O que vai ser criado (ex.: "Vai criar 12 alimentos seus."). */
  summary: string;
  /** Linhas que entram (prontas + com aviso). */
  importable: number;
  /** CSV das linhas com erro (as colunas originais e a coluna "erro"), ou null se não houver. */
  errorCsv: string | null;
}

export interface ImportResult {
  kind: CsvKind;
  imported: number;
  /** Ex.: "12 alimentos importados." */
  summary: string;
  created: { foods?: number; recipes?: number; entries?: number; notes?: number; meals?: number; body?: number };
}
