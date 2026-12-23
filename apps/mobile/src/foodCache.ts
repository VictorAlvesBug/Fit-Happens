import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Food } from "@fit-happens/shared";

/**
 * Alimentos vistos na busca. Servem para a tela de quantidade abrir sem nova chamada à API e,
 * guardados no aparelho, para a busca continuar funcionando sem conexão.
 */
const foods = new Map<string, Food>();
const MAX_KNOWN = 600;
const KEY = (userId: string) => `fh:foods:${userId}`;
let owner: string | null = null;
let saveTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleSave() {
  if (!owner || saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    if (!owner) return;
    const list = [...foods.values()].slice(-MAX_KNOWN);
    AsyncStorage.setItem(KEY(owner), JSON.stringify(list)).catch(() => {});
  }, 1500);
}

export const rememberFoods = (list: Food[]) => {
  for (const f of list) {
    foods.delete(f._id); // volta para o fim: os mais recentes ficam
    foods.set(f._id, f);
  }
  scheduleSave();
};

export const cachedFood = (id: string) => foods.get(id);

/** Carrega do aparelho os alimentos já vistos por esta conta. */
export async function loadKnownFoods(userId: string): Promise<void> {
  owner = userId;
  try {
    const raw = await AsyncStorage.getItem(KEY(userId));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    if (Array.isArray(list)) for (const f of list as Food[]) if (f && typeof f._id === "string" && !foods.has(f._id)) foods.set(f._id, f);
  } catch {
    // cópia corrompida: a busca volta a encher o cache
  }
}

export async function clearKnownFoods(userId: string): Promise<void> {
  foods.clear();
  owner = null;
  await AsyncStorage.removeItem(KEY(userId)).catch(() => {});
}

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Busca nos alimentos já vistos neste aparelho (sem conexão): todas as palavras precisam aparecer no nome ou na marca. */
export function searchKnownFoods(query: string, opts: { userId?: string; mineOnly?: boolean; limit?: number } = {}): Food[] {
  const terms = plain(query).split(/\s+/).filter(Boolean);
  const pool = [...foods.values()].reverse().filter((f) => !opts.mineOnly || f.ownerId === opts.userId);
  if (!terms.length) return pool.slice(0, opts.limit ?? 30);
  const scored: { f: Food; score: number }[] = [];
  for (const f of pool) {
    const name = plain(f.name);
    const hay = `${name} ${plain(f.brand ?? "")}`;
    if (!terms.every((t) => hay.includes(t))) continue;
    const score = name.startsWith(terms[0]!) ? 0 : name.split(/\s+/).some((w) => w.startsWith(terms[0]!)) ? 1 : 2;
    scored.push({ f, score });
  }
  scored.sort((a, b) => a.score - b.score || a.f.name.length - b.f.name.length);
  return scored.slice(0, opts.limit ?? 30).map((x) => x.f);
}
