import { EJSON } from "bson";

/** Divide uma linha em palavras, mantendo juntos textos entre aspas e blocos {…} ou […]. */
export function tokenize(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quote) {
      cur += ch;
      if (ch === "\\" && i + 1 < line.length) cur += line[++i];
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === "{" || ch === "[") {
      depth++;
      cur += ch;
    } else if (ch === "}" || ch === "]") {
      depth--;
      cur += ch;
    } else if (/\s/.test(ch) && depth <= 0) {
      if (cur) out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (quote || depth > 0) throw new Error("Aspas ou chaves sem fechar.");
  if (cur) out.push(cur);
  return out;
}

/** Lê um JSON estendido (aceita {"$date": "..."} e {"$oid": "..."}); aspas simples são aceitas nas bordas. */
export function parseJson(text: string, what = "JSON"): Record<string, unknown> {
  try {
    const v = EJSON.parse(text, { relaxed: true }) as unknown;
    if (v === null || typeof v !== "object" || Array.isArray(v)) throw new Error("esperava um objeto");
    return v as Record<string, unknown>;
  } catch (e) {
    throw new Error(`${what} inválido: ${e instanceof Error ? e.message : e}`);
  }
}

export type Args = { positional: string[]; flags: Record<string, string | true> };

/** Separa `--limite 20`, `--yes` etc. do restante. */
export function splitArgs(tokens: string[]): Args {
  const positional: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.startsWith("--")) {
      const next = tokens[i + 1];
      if (next !== undefined && !next.startsWith("--") && !["yes", "sim"].includes(t.slice(2))) flags[t.slice(2)] = tokens[++i]!;
      else flags[t.slice(2)] = true;
    } else positional.push(t);
  }
  return { positional, flags };
}

/** Um filtro pode ser um objeto JSON ou, se não começar com "{", o _id do registro. */
export function toFilter(text: string | undefined): Record<string, unknown> {
  if (!text) return {};
  const t = text.trim();
  return t.startsWith("{") ? parseJson(t, "Filtro") : { _id: t.replace(/^["']|["']$/g, "") };
}
