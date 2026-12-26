/** "Arroz (cópia 2)" -> "Arroz": o nome sem o sufixo de cópia. */
export const copyStem = (name: string): string => name.replace(/ \(cópia( \d+)?\)$/, "");

/**
 * Primeiro nome de cópia livre ("Arroz (cópia)", "Arroz (cópia 2)"...), dado o que o usuário já tem.
 * `taken(candidate)` diz se o nome (com a marca do item, se for alimento) já existe.
 */
export function nextCopyName(base: string, taken: (candidate: string) => boolean): string {
  const stem = copyStem(base);
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? `${stem} (cópia)` : `${stem} (cópia ${n})`;
    if (!taken(candidate)) return candidate;
  }
  return `${stem} (cópia)`;
}
