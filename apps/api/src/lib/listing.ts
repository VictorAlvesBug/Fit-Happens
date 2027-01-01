import { HttpError } from "@/lib/http";

/** Ordem das listas "Meus Alimentos" e "Minhas Receitas": nome, data de criação ou última modificação. */
export type SortKey = "name" | "created" | "updated";

/**
 * Origens aceitas em `origin` (lista separada por vírgulas, vale qualquer uma): criador e fonte dos dados.
 * `imported` = importado por planilha no app ou pelo script de importação (mfp-import); "mine" não inclui os importados.
 */
export const ORIGINS = ["mine", "others", "imported", "taco", "tbca", "off", "mfp-import"] as const;
export type Origin = (typeof ORIGINS)[number];

export interface ListOptions {
  sort: SortKey;
  /** asc = A→Z / mais antigos primeiro; desc = Z→A / mais recentes primeiro. */
  order: "asc" | "desc";
  origins: Origin[];
  /** only = só favoritos; not = só não favoritos; sem valor = todos. */
  favorite?: "only" | "not";
  createdFrom?: string;
  createdTo?: string;
  updatedFrom?: string;
  updatedTo?: string;
}

const instant = (params: URLSearchParams, name: string) => {
  const v = params.get(name);
  if (!v) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v) || Number.isNaN(Date.parse(v))) throw new HttpError(400, `${name} deve ser um instante ISO (ex.: 2026-12-01T03:00:00.000Z)`);
  return v;
};

/** Lê `sort`, `order`, `origin`, `createdFrom/To` e `updatedFrom/To`. Sem nada: alfabética A→Z, sem filtros (como sempre foi). */
export function readListOptions(params: URLSearchParams): ListOptions {
  const sort = params.get("sort") ?? "name";
  if (sort !== "name" && sort !== "created" && sort !== "updated") throw new HttpError(400, "sort deve ser name, created ou updated");
  const order = params.get("order") ?? (sort === "name" ? "asc" : "desc");
  if (order !== "asc" && order !== "desc") throw new HttpError(400, "order deve ser asc ou desc");
  const origins = (params.get("origin") ?? "").split(",").map((o) => o.trim()).filter(Boolean);
  for (const o of origins) if (!(ORIGINS as readonly string[]).includes(o)) throw new HttpError(400, `origin inválido: ${o}`);
  const fav = params.get("favorite");
  if (fav && fav !== "only" && fav !== "not") throw new HttpError(400, "favorite deve ser only ou not");
  return {
    sort,
    order,
    origins: [...new Set(origins)] as Origin[],
    favorite: (fav as "only" | "not" | null) ?? undefined,
    createdFrom: instant(params, "createdFrom"),
    createdTo: instant(params, "createdTo"),
    updatedFrom: instant(params, "updatedFrom"),
    updatedTo: instant(params, "updatedTo"),
  };
}

/** O alimento veio de importação (planilha no app ou script). */
export const isImportedFood = (f: { source: string; imported?: boolean }) => f.source === "mfp-import" || f.imported === true;

interface Listed {
  name: string;
  createdAt: string;
  updatedAt: string;
}

/** Filtra por data de criação e de edição (intervalos inclusivos). */
export function inDateRanges(item: Listed, o: ListOptions): boolean {
  return (
    (!o.createdFrom || item.createdAt >= o.createdFrom) &&
    (!o.createdTo || item.createdAt <= o.createdTo) &&
    (!o.updatedFrom || item.updatedAt >= o.updatedFrom) &&
    (!o.updatedTo || item.updatedAt <= o.updatedTo)
  );
}

/** Ordena a lista inteira (antes de fatiar a página). Empates saem em ordem alfabética. Item nunca editado tem `updatedAt` = criação. */
export function sortListed<T extends Listed>(list: T[], o: ListOptions): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "pt-BR");
  const dir = o.order === "asc" ? 1 : -1;
  const key = (x: T) => (o.sort === "created" ? x.createdAt : x.updatedAt);
  return [...list].sort((a, b) => (o.sort === "name" ? dir * byName(a, b) : dir * key(a).localeCompare(key(b)) || byName(a, b)));
}

/** Favoritos do usuário (ids de alimentos e receitas, da estrela). */
export async function favoriteIds(db: import("mongodb").Db, userId: string): Promise<Set<string>> {
  const { collections } = await import("@/lib/mongodb");
  const u = await collections(db).users.findOne({ _id: userId }, { projection: { "settings.favorites": 1 } });
  return new Set(u?.settings?.favorites ?? []);
}

/** Aplica `favorite=only|not` (sem valor, não filtra). */
export const byFavorite = <T extends { _id: string }>(list: T[], o: ListOptions, favs: Set<string>): T[] =>
  o.favorite ? list.filter((x) => favs.has(x._id) === (o.favorite === "only")) : list;
