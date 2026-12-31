import { scaleNutrients, type DiaryEntry, type Food, type ItemOrigin, type Nutrients } from "@fit-happens/shared";

export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export const todayISO = () => toISODate(new Date());

/** Dia (no fuso do aparelho) de um instante ISO, como "10/12/2026": para "Criado em". */
export function createdDate(iso: string): string {
  return brDate(toISODate(new Date(iso)));
}

/** Dia da última edição, ou null se o item nunca foi editado depois de criado (margem de 1 minuto). */
export function editedDate(createdAt: string, updatedAt?: string): string | null {
  if (!updatedAt) return null;
  const diff = new Date(updatedAt).getTime() - new Date(createdAt).getTime();
  return diff > 60_000 ? createdDate(updatedAt) : null;
}

/** Instantes (ISO) do começo do dia `from` e do fim do dia `to` no fuso do aparelho, para filtrar por data de criação. */
export const dayStartISO = (iso: string) => new Date(`${iso}T00:00:00`).toISOString();
export const dayEndISO = (iso: string) => new Date(`${iso}T23:59:59.999`).toISOString();

/** "Hoje", "Ontem", "Amanhã" ou "qua., 10 de dez.". */
export function dayLabel(iso: string): string {
  const today = todayISO();
  if (iso === today) return "Hoje";
  if (iso === addDays(today, -1)) return "Ontem";
  if (iso === addDays(today, 1)) return "Amanhã";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "short" });
}

/** Número no formato brasileiro, com no máximo `decimals` casas. */
export const fmt = (n: number, decimals = 1) =>
  n.toLocaleString("pt-BR", { maximumFractionDigits: decimals, minimumFractionDigits: 0 });

/** Horário típico de cada refeição pelo nome (sem acento, minúsculas); quem não bate com nenhum é encaixado pela ordem. */
const MEAL_HOURS: [RegExp, number][] = [
  [/cafe|desjejum/, 7.5],
  [/colacao|brunch|lanche da manha|lanchinho da manha/, 10],
  [/almoco/, 12.5],
  [/lanche|merenda|cafe da tarde/, 16],
  [/jantar|janta/, 20],
  [/ceia|lanche da noite/, 22.5],
];
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Refeição provável agora, pelo horário do dia, só como sugestão inicial (o painel sempre deixa trocar).
 * Cada refeição tem um horário típico, reconhecido pelo nome (café, colação, almoço, lanche, jantar, ceia) ou
 * pelo id das padrão; as que não têm nome conhecido ficam entre as vizinhas, na ordem da lista (sem nenhuma
 * conhecida, o dia das 5h à meia-noite é dividido em partes iguais). Vale a refeição de horário mais próximo;
 * de madrugada (antes das 5h) conta como o fim do dia anterior.
 */
export function mealForNow(slots: { id: string; name?: string; order: number }[], now: Date = new Date()): string {
  const list = [...slots].sort((a, b) => a.order - b.order);
  if (!list.length) return "";
  let hour = now.getHours() + now.getMinutes() / 60;
  if (hour < 5) hour += 24;
  const known = list.map((m) => {
    const key = plain(`${m.id} ${m.name ?? ""}`);
    // Os nomes compostos primeiro: "café da tarde" é lanche; "lanche da manhã" é colação; "lanche da noite" é ceia.
    if (/cafe da tarde/.test(key)) return 16;
    if (/lanche da manha|lanchinho da manha/.test(key)) return 10;
    if (/lanche da noite/.test(key)) return 22.5;
    return MEAL_HOURS.find(([re]) => re.test(key))?.[1] ?? null;
  });
  const times = known.map((t, i) => {
    if (t != null) return t;
    let prev = -1;
    let next = -1;
    for (let j = i - 1; j >= 0; j--) if (known[j] != null) { prev = j; break; }
    for (let j = i + 1; j < known.length; j++) if (known[j] != null) { next = j; break; }
    if (prev >= 0 && next >= 0) return known[prev]! + ((known[next]! - known[prev]!) * (i - prev)) / (next - prev);
    if (prev >= 0) return Math.min(known[prev]! + 2.5 * (i - prev), 23.5);
    if (next >= 0) return Math.max(known[next]! - 2.5 * (next - i), 5.5);
    return 5 + ((i + 0.5) * 19) / list.length;
  });
  let best = 0;
  times.forEach((t, i) => {
    if (Math.abs(t - hour) < Math.abs(times[best]! - hour)) best = i;
  });
  return list[best]!.id;
}

/**
 * Valor para os campos coloridos (calorias e macros): no máximo 4 caracteres, contando a vírgula.
 * Casas decimais saem primeiro nos valores altos (1234,5 → 1235; 123,45 → 123; 12,345 → 12,3);
 * os pequenos mantêm (1,23; 0,12). Só muda o que é mostrado, nunca o valor guardado.
 * Aceita número ou texto com vírgula/ponto decimal, sem separador de milhar; texto que não é número volta igual.
 */
export function fit4(v: number | string | null | undefined): string {
  if (v == null) return "";
  const text = typeof v === "number" ? String(v) : v;
  const plain = text.replace(".", ",");
  // Curto (ou ainda sendo digitado, como "12,"): fica como está.
  if (plain.length <= 4) return plain;
  const n = Number(text.trim().replace(",", "."));
  if (!Number.isFinite(n)) return plain;
  const abs = Math.abs(n);
  const intDigits = Math.max(1, String(Math.floor(abs)).length);
  for (let decimals = Math.max(0, 3 - intDigits); decimals >= 0; decimals--) {
    const f = 10 ** decimals;
    const out = String(Math.round(n * f) / f).replace(".", ",");
    if (out.length <= 4) return out;
  }
  return String(Math.round(n));
}

/** Lê "1,5" ou "1.5"; devolve null se não for um número positivo. */
export function parseQuantity(text: string): number | null {
  const n = Number(text.trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const entryNutrients = (e: Pick<DiaryEntry, "grams" | "snapshot">): Nutrients =>
  scaleNutrients(e.snapshot.per100g, e.grams);

/** "150 g" ou "2 fatia (60 g)"; na adição rápida, os macros ("C 45 g · G 12 g · P 5 g"). */
export function quantityLabel(e: Pick<DiaryEntry, "grams" | "serving"> & Partial<Pick<DiaryEntry, "quick">>): string {
  if (e.quick) {
    const q = e.quick;
    return `C ${fmt(q.carbs)} g · G ${fmt(q.fat)} g · P ${fmt(q.protein)} g${q.alcohol ? ` · Álcool ${fmt(q.alcohol)} g` : ""}`;
  }
  if (!e.serving) return `${fmt(e.grams)} g`;
  return `${fmt(e.serving.quantity, 2)} ${e.serving.name} (${fmt(e.grams)} g)`;
}

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** "Qui, 10/12/2026". */
export function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${WEEKDAYS[new Date(`${iso}T12:00:00`).getDay()]}, ${d}/${m}/${y}`;
}

/** "10/12/2026". */
export function brDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** "Hoje", "Ontem", "Amanhã" ou "10/12/2026": para frases como "Almoço de Hoje". */
export function dayName(iso: string): string {
  const today = todayISO();
  if (iso === today) return "Hoje";
  if (iso === addDays(today, -1)) return "Ontem";
  if (iso === addDays(today, 1)) return "Amanhã";
  return brDate(iso);
}

/** "@NomeSemEspacos": como os alimentos do usuário aparecem na busca. */
export function userHandle(name: string, chosen?: string): string {
  if (chosen) return `@${chosen}`;
  const handle = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_]/g, "");
  return `@${handle || "voce"}`;
}

/** Macros em uma linha: "C 42 g · G 0,3 g · P 3,8 g". */
export const macroLine = (n: { carbsTotal: number; fat: number; protein: number }) =>
  `C ${fmt(n.carbsTotal)} g · G ${fmt(n.fat)} g · P ${fmt(n.protein)} g`;

/** Macros sem unidade, para caber numa linha na busca: "C 42 · G 0,3 · P 3,8". */
export const macroLineShort = (n: { carbsTotal: number; fat: number; protein: number }) =>
  `C ${fmt(n.carbsTotal)} · G ${fmt(n.fat)} · P ${fmt(n.protein)}`;

/** Origem do alimento na busca: "Nativo" (TACO), "@usuário" (do próprio usuário) etc. */
export function foodOwner(food: Pick<Food, "source" | "ownerId">, user?: { _id: string; name: string; handle?: string } | null): { label: string; mine: boolean } {
  if (food.ownerId && food.ownerId === user?._id) return { label: userHandle(user.name, user.handle), mine: true };
  if (food.source === "taco" || food.source === "tbca") return { label: "Nativo", mine: false };
  if (food.source === "off") return { label: "Open Food Facts", mine: false };
  return { label: "Comunidade", mine: false };
}

/**
 * Linha 2 das listas: origem e marca ("@usuário | Marca", "Nativo", "Receita").
 * `label` vai em destaque (azul) na busca; `brand` vem depois da barra, quando existe.
 */
export function originParts(
  type: string,
  origin: ItemOrigin | undefined,
  user?: { _id: string; name: string; handle?: string } | null,
): { label: string; brand?: string } | null {
  if (type === "recipe") return { label: "Receita" };
  if (type !== "food" || !origin?.source) return null;
  return { label: foodOwner({ source: origin.source, ownerId: origin.ownerId ?? null }, user).label, ...(origin.brand ? { brand: origin.brand } : {}) };
}
export const originText = (parts: { label: string; brand?: string } | null) => (parts ? (parts.brand ? `${parts.label} · ${parts.brand}` : parts.label) : null);

/** O nome vem com a marca entre parênteses ("Aveia (Carref Viver)"); na linha 1 fica só o nome, a marca vai na linha 2. */
export const nameWithoutBrand = (name: string, brand?: string) => (brand && name.endsWith(` (${brand})`) ? name.slice(0, -(brand.length + 3)) : name);
