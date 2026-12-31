import type { DiaryEntry } from "@fit-happens/shared";

/**
 * Campos que a API calcula só ao ler o dia (origem, "desatualizado", "Personalizado").
 * Ao mover, o item não muda de conteúdo: a resposta do servidor ganha de volta o que o cache já tinha,
 * para a linha não perder "Nativo", "Receita" ou a etiqueta até recarregar.
 */
export function keepComputed(old: DiaryEntry | undefined, fresh: DiaryEntry): DiaryEntry {
  if (!old) return fresh;
  return {
    ...(old.origin !== undefined ? { origin: old.origin } : {}),
    ...(old.foodStatus !== undefined ? { foodStatus: old.foodStatus } : {}),
    ...(old.recipeStatus !== undefined ? { recipeStatus: old.recipeStatus } : {}),
    ...fresh,
  };
}
