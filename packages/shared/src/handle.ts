/** "Seu nome de usuário": letras (maiúsculas e minúsculas), números e "_", de 3 a 20 caracteres. Único pelo texto exato. */
export const HANDLE_MIN = 3;
export const HANDLE_MAX = 20;
export const HANDLE_PATTERN = /^[A-Za-z0-9_]{3,20}$/;

export const isValidHandle = (h: string) => HANDLE_PATTERN.test(h);

/** Sugestão inicial a partir do nome da conta Google: sem espaços nem acentos ("Victor Alves" vira "VictorAlves"). */
export function deriveHandle(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_]/g, "")
    .slice(0, HANDLE_MAX);
  return base.length >= HANDLE_MIN ? base : (base + "usuario").slice(0, HANDLE_MAX);
}
