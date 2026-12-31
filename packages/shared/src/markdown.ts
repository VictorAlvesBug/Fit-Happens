/**
 * Markdown simples do app (notas, descrição da receita e avisos): título (#, ## ou ###), negrito (**texto**),
 * lista (- item ou * item) e link https (https://… ou [texto](https://…)). Sem imagens, tabelas, HTML nem itálico:
 * só https abre, e sempre fora do app. Texto puro continua valendo (nada muda para quem não usa).
 */

export type InlineToken =
  | { type: "text"; raw: string }
  | { type: "bold"; raw: string; inner: string }
  | { type: "link"; raw: string; label: string; url: string }
  | { type: "url"; raw: string; url: string };

export type BlockKind = "title" | "subtitle" | "item" | "para" | "blank";
export interface Block {
  kind: BlockKind;
  /** Nível do título (1, 2 ou 3 cerquilhas); só nos blocos "title" e "subtitle". */
  level?: 1 | 2 | 3;
  /** Linha inteira, como digitada. */
  raw: string;
  /** Marcador do começo ("# ", "## ", "- "), vazio nos demais. */
  marker: string;
  tokens: InlineToken[];
}

const INLINE = /\*\*(?=\S)([^\n]+?)(?<=\S)\*\*|\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)|https:\/\/[^\s<>()]+/g;
const TRAILING = /[.,;:!?]+$/;

/** Quebra uma linha em pedaços; juntando os `raw` de todos dá a linha original, caractere por caractere. */
export function tokenizeInline(line: string): InlineToken[] {
  const out: InlineToken[] = [];
  let last = 0;
  const text = (raw: string) => {
    if (raw) out.push({ type: "text", raw });
  };
  for (const m of line.matchAll(INLINE)) {
    const start = m.index ?? 0;
    text(line.slice(last, start));
    let raw = m[0];
    if (m[1] != null) out.push({ type: "bold", raw, inner: m[1] });
    else if (m[3] != null) out.push({ type: "link", raw, label: m[2]!, url: m[3] });
    else {
      // Endereço solto: pontuação no fim da frase não faz parte dele.
      const punct = TRAILING.exec(raw)?.[0] ?? "";
      raw = raw.slice(0, raw.length - punct.length);
      out.push({ type: "url", raw, url: raw });
      text(punct);
    }
    last = start + m[0].length;
  }
  text(line.slice(last));
  return out;
}

/** Só endereços https abrem. */
export const isSafeUrl = (url: string): boolean => /^https:\/\/[^\s]+$/.test(url);

export function parseBlocks(src: string): Block[] {
  return src.split("\n").map((raw): Block => {
    if (!raw.trim()) return { kind: "blank", raw, marker: "", tokens: [] };
    const title = /^(#{1,3}) +(.*)$/.exec(raw);
    if (title) {
      const marker = raw.slice(0, raw.length - title[2]!.length);
      const level = title[1]!.length as 1 | 2 | 3;
      return { kind: level === 1 ? "title" : "subtitle", level, raw, marker, tokens: tokenizeInline(title[2]!) };
    }
    const item = /^([-*]) +(.*)$/.exec(raw);
    if (item) return { kind: "item", raw, marker: raw.slice(0, raw.length - item[2]!.length), tokens: tokenizeInline(item[2]!) };
    return { kind: "para", raw, marker: "", tokens: tokenizeInline(raw) };
  });
}

const plainTokens = (tokens: InlineToken[]) => tokens.map((t) => (t.type === "bold" ? t.inner : t.type === "link" ? t.label : t.raw)).join("");

/** O texto sem os símbolos (para prévias de uma linha). */
export function stripMarkdown(src: string): string {
  return parseBlocks(src)
    .map((b) => (b.kind === "item" ? `• ${plainTokens(b.tokens)}` : plainTokens(b.tokens)))
    .join("\n");
}
