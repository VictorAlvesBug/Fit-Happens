import type { DiaryEntry } from "./types.ts";

/** Posição de um lançamento dentro da refeição: a ordem escolhida (`sortKey`) ou, sem ela, a hora do lançamento. */
export const entryOrderKey = (e: Pick<DiaryEntry, "sortKey" | "createdAt">): number => e.sortKey ?? Date.parse(e.createdAt);

/** Ordena lançamentos como aparecem na refeição (empate: pela hora do lançamento). */
export const byEntryOrder = (a: DiaryEntry, b: DiaryEntry): number =>
  entryOrderKey(a) - entryOrderKey(b) || a.createdAt.localeCompare(b.createdAt);

/**
 * Posições para `count` itens que vão entrar numa refeição, antes do item `beforeId`
 * (ou no fim, se for nulo/inexistente). `siblings` são os itens que já estão lá, sem os que vão entrar.
 */
export function placeKeys(siblings: DiaryEntry[], count: number, beforeId?: string | null): number[] {
  const sorted = [...siblings].sort(byEntryOrder);
  const at = beforeId ? sorted.findIndex((e) => e._id === beforeId) : -1;
  if (at < 0) {
    const last = sorted.length ? entryOrderKey(sorted[sorted.length - 1]!) : Date.now();
    return Array.from({ length: count }, (_, i) => last + 1 + i);
  }
  const next = entryOrderKey(sorted[at]!);
  const prev = at > 0 ? entryOrderKey(sorted[at - 1]!) : next - (count + 1);
  const step = (next - prev) / (count + 1);
  return Array.from({ length: count }, (_, i) => prev + step * (i + 1));
}
