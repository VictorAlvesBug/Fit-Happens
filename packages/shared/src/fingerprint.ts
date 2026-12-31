/**
 * Impressão curta de um texto (FNV-1a de 32 bits + tamanho), igual no aparelho e na API.
 * Serve para o aparelho dizer "a nota que eu tinha era esta" sem mandar o texto inteiro num cabeçalho.
 */
export function textFingerprint(text: string): string {
  const t = text.trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) {
    h ^= t.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(16)}-${t.length}`;
}
