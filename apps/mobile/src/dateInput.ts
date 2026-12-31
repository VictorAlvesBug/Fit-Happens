/** Campo de data digitável (DD/MM/AAAA): só aceita o que ainda pode virar uma data válida. */

const daysIn = (y: number, m: number) => new Date(y, m, 0).getDate();

/** Recebe o texto digitado e devolve "DD/MM/AAAA" parcial, descartando dígitos que tornariam a data impossível. */
export function maskDateInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  let out = "";
  for (const ch of digits) {
    const next = out.replace(/\D/g, "") + ch;
    if (!partialOk(next)) break;
    out = next;
  }
  const d = out;
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

function partialOk(d: string): boolean {
  if (d.length >= 1 && Number(d[0]) > 3) return false;
  if (d.length >= 2) {
    const day = Number(d.slice(0, 2));
    if (day < 1 || day > 31) return false;
  }
  if (d.length >= 3 && Number(d[2]) > 1) return false;
  if (d.length >= 4) {
    const mo = Number(d.slice(2, 4));
    if (mo < 1 || mo > 12) return false;
    if (Number(d.slice(0, 2)) > daysIn(2000 + 4, mo) && mo !== 2) return false;
    if (Number(d.slice(0, 2)) > 29 && mo === 2) return false;
  }
  if (d.length === 8) return parseBrDate(`${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`) !== null;
  return true;
}

/** "31/12/2026" → "2026-12-31"; null se incompleta ou inválida (ex.: 29/02/2027). */
export function parseBrDate(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return null;
  const day = Number(m[1]);
  const mo = Number(m[2]);
  const y = Number(m[3]);
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || day < 1 || day > daysIn(y, mo)) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}
