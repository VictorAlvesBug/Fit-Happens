import AsyncStorage from "@react-native-async-storage/async-storage";
import type { FoodFilters } from "@/components/FoodFiltersSheet";

/** Ordem de Meus Alimentos e Minhas Receitas: alfabética, data de criação ou última modificação. */
export type SortKey = "name" | "created" | "updated";
export interface ItemsSort {
  key: SortKey;
  /** asc = A→Z / mais antigos primeiro; desc = Z→A / mais recentes primeiro. */
  dir: "asc" | "desc";
}
export const DEFAULT_SORT: ItemsSort = { key: "name", dir: "asc" };

export const SORT_OPTIONS: { key: SortKey; label: string; hint?: string }[] = [
  { key: "name", label: "Ordem alfabética" },
  { key: "created", label: "Data de criação" },
  { key: "updated", label: "Última modificação", hint: "Itens nunca editados valem pela data de criação" },
];

/** Rótulos do sentido: A→Z / Z→A para o nome, mais antigos / mais recentes para as datas. */
export const dirLabels = (key: SortKey): { asc: string; desc: string } =>
  key === "name" ? { asc: "A → Z", desc: "Z → A" } : { asc: "Mais antigos primeiro", desc: "Mais recentes primeiro" };

/** Ao trocar de critério, o sentido volta ao natural dele: A→Z no nome, mais recentes primeiro nas datas. */
export const naturalDir = (key: SortKey): ItemsSort["dir"] => (key === "name" ? "asc" : "desc");

export const sortQuery = (s: ItemsSort) => `sort=${s.key}&order=${s.dir}`;

export interface ItemsView {
  sort: ItemsSort;
  foods: FoodFilters;
  recipes: FoodFilters;
}

const key = (userId: string) => `fh:items:view:${userId}`;

/** A ordem e os filtros escolhidos ficam guardados no aparelho (um conjunto por usuário). */
export async function loadItemsView(userId: string): Promise<Partial<ItemsView>> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    return raw ? (JSON.parse(raw) as Partial<ItemsView>) : {};
  } catch {
    return {};
  }
}

export const saveItemsView = (userId: string, v: ItemsView) => AsyncStorage.setItem(key(userId), JSON.stringify(v)).catch(() => {});
