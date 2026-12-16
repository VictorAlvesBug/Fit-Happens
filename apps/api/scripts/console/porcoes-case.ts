/** Nomes padronizados das porções caseiras (primeira letra maiúscula, resto minúsculo). */
export const CASEIRAS = ["xícara", "colher de sopa", "colher de chá", "colher de café"];

const key = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

/** "colher de sopa" → "Colher de sopa". */
export function capitalizar(s: string): string {
  const t = s.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
  return t.charAt(0).toLocaleUpperCase("pt-BR") + t.slice(1);
}

export interface Serving {
  name: string;
  grams: number;
  [k: string]: unknown;
}

/**
 * Padroniza só as porções caseiras (xícara e colheres). Porções com o mesmo nome padronizado
 * viram uma só (fica a última cadastrada). Devolve `null` se nada muda.
 */
export function padronizarPorcoes(servings: Serving[]): { servings: Serving[]; mudancas: string[] } | null {
  const alvo = new Set(CASEIRAS.map(key));
  const out: Serving[] = [];
  const mudancas: string[] = [];
  for (const s of servings) {
    if (!alvo.has(key(s.name))) {
      out.push(s);
      continue;
    }
    const novo = capitalizar(s.name);
    const i = out.findIndex((o) => alvo.has(key(o.name)) && key(o.name) === key(novo));
    if (i >= 0) {
      mudancas.push(`${out[i]!.name} + ${s.name} → ${novo} (duplicada, fica ${s.grams} g)`);
      out[i] = { ...s, name: novo };
    } else {
      if (s.name !== novo) mudancas.push(`${s.name} → ${novo}`);
      out.push({ ...s, name: novo });
    }
  }
  return mudancas.length ? { servings: out, mudancas } : null;
}
