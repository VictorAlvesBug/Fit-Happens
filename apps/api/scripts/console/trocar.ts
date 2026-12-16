/** Escolha do alimento válido que substitui um alimento "(old)" nas receitas. */

export interface FoodLike {
  _id: string;
  name: string;
  brand?: string | null;
  per100g?: Record<string, unknown> | null;
  servings?: unknown[] | null;
}

/** Um grupo de "mesmo alimento" (os padrões de nome do arquivo de porções). */
export interface Group {
  name: RegExp;
  brand?: RegExp;
  exactName?: string;
}

const OLD = /\s*\(old\)\s*/gi;
export const isOld = (f: { name: string }): boolean => /\(old\)\s*$/i.test(f.name.trim());

/** Sem "(old)", acentos, maiúsculas, pontuação e espaços repetidos. */
export function norm(text: string | null | undefined): string {
  return (text ?? "")
    .replace(OLD, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&nbsp;|[^a-z0-9%]+/g, " ")
    .trim();
}

export function score(f: FoodLike): number {
  return Object.values(f.per100g ?? {}).filter((v) => v != null).length * 10 + (f.servings?.length ?? 0) + (f.brand ? 1 : 0);
}

/** Mesma marca, tolerando complementos ("Piracanjuba (+ cálcio)" × "Piracanjuba"). */
export function sameBrand(a: string, b: string): boolean {
  if (!a || !b) return false;
  return a === b || a.startsWith(`${b} `) || b.startsWith(`${a} `);
}

const best = (list: FoodLike[], brand: string): FoodLike | undefined => {
  const sameBrand_ = brand ? list.filter((f) => sameBrand(norm(f.brand), brand)) : [];
  const pool = sameBrand_.length ? sameBrand_ : list;
  return [...pool].sort((a, b) => score(b) - score(a))[0];
};

export function inGroup(f: FoodLike, g: Group): boolean {
  if (g.exactName != null && f.name.trim() !== g.exactName) return false;
  return g.name.test(norm(f.name) === "" ? "" : f.name.replace(OLD, " ").trim()) && (!g.brand || g.brand.test(f.brand ?? ""));
}

export type Pick = { to: FoodLike; why: "mesmo nome e marca" | "mesmo nome" | "mesmo grupo" };

/** Alimento válido que deve ocupar o lugar de `old`, ou undefined se não houver correspondente. */
export function pickReplacement(old: FoodLike, valid: FoodLike[], groups: Group[]): Pick | undefined {
  const key = norm(old.name);
  const brand = norm(old.brand);
  const same = valid.filter((f) => norm(f.name) === key);
  if (same.length) {
    const withBrand = same.filter((f) => sameBrand(norm(f.brand), brand));
    const to = best(same, brand);
    if (to) return { to, why: withBrand.length ? "mesmo nome e marca" : "mesmo nome" };
  }
  for (const g of groups) {
    if (!inGroup(old, g)) continue;
    const to = best(valid.filter((f) => inGroup(f, g)), brand);
    if (to) return { to, why: "mesmo grupo" };
  }
  return undefined;
}

export interface Ingredient {
  type: string;
  refId: string;
  grams: number;
  serving?: { name: string; quantity: number };
}

/** Troca os ingredientes de alimento conforme o mapa; descarta o "serving" se o novo alimento não tem aquela porção. */
export function swapIngredients(
  ingredients: Ingredient[],
  map: Map<string, FoodLike>,
): { ingredients: Ingredient[]; changed: number } {
  let changed = 0;
  const out = ingredients.map((ing) => {
    const to = ing.type === "food" ? map.get(ing.refId) : undefined;
    if (!to) return ing;
    changed++;
    const next: Ingredient = { ...ing, refId: to._id };
    if (ing.serving && !(to.servings ?? []).some((s) => (s as { name?: string }).name === ing.serving!.name)) delete next.serving;
    return next;
  });
  return { ingredients: out, changed };
}

/** Alimentos que compartilham a primeira palavra do nome: ajuda a escolher à mão quando não há correspondente. */
export function candidates(old: FoodLike, valid: FoodLike[], max = 3): FoodLike[] {
  const first = norm(old.name).split(" ")[0];
  if (!first) return [];
  return valid.filter((f) => norm(f.name).split(" ")[0] === first).sort((a, b) => score(b) - score(a)).slice(0, max);
}

/** Procura "Nome" ou "Nome (Marca)" entre os alimentos (nome sem acento/caixa; marca opcional). */
export function findByText(text: string, foods: FoodLike[]): FoodLike[] {
  const m = text.trim().match(/^(.*?)(?:\s*\(([^()]*)\))?$/);
  const name = norm(m?.[1] ?? text);
  const brand = norm(m?.[2]);
  return foods.filter((f) => norm(f.name) === name && (!brand || sameBrand(norm(f.brand), brand)));
}
