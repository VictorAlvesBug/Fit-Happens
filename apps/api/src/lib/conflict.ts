/**
 * Alterações feitas sem conexão e enviadas depois: detecta quando outro aparelho mudou o mesmo
 * campo no meio tempo. O aparelho manda, em cabeçalhos opcionais (versões antigas do app não os
 * mandam e tudo funciona como antes):
 *  - `X-Changed-At`: quando a alteração foi feita (milissegundos);
 *  - `X-Base`: JSON com o valor que cada campo alterado tinha quando o aparelho fez a alteração.
 * Campo que o servidor ainda tem como a base (ou que já está igual ao novo) é aplicado. Campo que
 * outro aparelho mudou para outro valor é conflito: vale a alteração mais recente.
 */

import { textFingerprint } from "@fit-happens/shared";

export type ChangeFieldKey = string;

export interface ChangeHints {
  at: number;
  base: Record<string, unknown>;
}

export interface FieldConflict {
  key: ChangeFieldKey;
  /** O valor que este aparelho queria. */
  mine: unknown;
  /** O valor que o servidor tinha (de outro aparelho). */
  theirs: unknown;
}

export interface ChangeResolution {
  /** O que gravar agora (pode ser vazio). */
  apply: Record<string, unknown>;
  conflicts: FieldConflict[];
  /** Quem vale agora nos campos em conflito; nulo sem conflito. */
  winner: "mine" | "theirs" | null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Lê os cabeçalhos opcionais; devolve nulo se faltarem ou estiverem malformados (aí vale o comportamento antigo). */
export function parseChangeHints(req: Request): ChangeHints | null {
  const atRaw = req.headers.get("x-changed-at");
  const baseRaw = req.headers.get("x-base");
  if (!atRaw || !baseRaw) return null;
  const at = Number(atRaw);
  if (!Number.isFinite(at) || at <= 0) return null;
  try {
    const base: unknown = JSON.parse(decodeURIComponent(baseRaw));
    if (!base || typeof base !== "object" || Array.isArray(base)) return null;
    return { at, base: base as Record<string, unknown> };
  } catch {
    return null;
  }
}

/**
 * Campos de um lançamento (`grams`, `serving`, `date`, `mealSlotId`). Campos sem base conhecida
 * (ou fora dessa lista) não passam pela detecção.
 */
export function resolveFieldChange(
  patch: Record<string, unknown>,
  hints: ChangeHints,
  current: Record<string, unknown>,
  currentUpdatedAt: string | undefined,
  tracked: readonly string[],
): ChangeResolution {
  const conflicts: FieldConflict[] = [];
  for (const key of Object.keys(patch)) {
    if (!tracked.includes(key) || !(key in hints.base)) continue;
    if (same(current[key], hints.base[key]) || same(current[key], patch[key])) continue;
    conflicts.push({ key, mine: patch[key], theirs: current[key] });
  }
  if (!conflicts.length) return { apply: { ...patch }, conflicts, winner: null };
  const theirsAt = currentUpdatedAt ? Date.parse(currentUpdatedAt) : 0;
  const winner = Number.isFinite(theirsAt) && theirsAt > hints.at ? "theirs" : "mine";
  const apply = { ...patch };
  if (winner === "theirs") for (const c of conflicts) delete apply[c.key];
  return { apply, conflicts, winner };
}

/**
 * Texto (nota do dia): o aparelho manda só a impressão (`textFingerprint`) do texto que tinha antes.
 * Conflito se o servidor tem um texto que não é a base nem o novo.
 */
export function resolveTextChange(
  text: string,
  hints: ChangeHints,
  currentText: string,
  currentUpdatedAt: string | undefined,
): ChangeResolution {
  const patch = { text: textFingerprint(text) };
  const current = { text: textFingerprint(currentText) };
  return resolveFieldChange(patch, { at: hints.at, base: { text: hints.base.text } }, current, currentUpdatedAt, ["text"]);
}
