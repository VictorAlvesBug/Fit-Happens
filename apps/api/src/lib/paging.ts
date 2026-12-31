import { HttpError } from "@/lib/http";

/** Tamanho máximo de uma página pedida com `limit`. */
export const MAX_PAGE = 200;

/**
 * Leitura dos parâmetros `limit` e `cursor` das listas. Sem `limit` devolve null: a lista vem inteira,
 * como sempre veio (os apps instalados não mandam esses parâmetros e continuam funcionando).
 * O cursor é a posição (a partir de 0) do próximo item, em texto, como a API o devolveu.
 */
export function readPage(params: URLSearchParams): { limit: number; offset: number } | null {
  const rawLimit = params.get("limit");
  if (rawLimit == null || rawLimit === "") return null;
  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE) throw new HttpError(400, `limit deve ser um inteiro de 1 a ${MAX_PAGE}`);
  const rawCursor = params.get("cursor");
  const offset = rawCursor == null || rawCursor === "" ? 0 : Number(rawCursor);
  if (!Number.isInteger(offset) || offset < 0) throw new HttpError(400, "cursor inválido");
  return { limit, offset };
}

/** Fatia uma lista já ordenada. `nextCursor` é null na última página. */
export function pageOf<T>(list: T[], page: { limit: number; offset: number }): { items: T[]; nextCursor: string | null } {
  const items = list.slice(page.offset, page.offset + page.limit);
  const next = page.offset + items.length;
  return { items, nextCursor: next < list.length ? String(next) : null };
}
