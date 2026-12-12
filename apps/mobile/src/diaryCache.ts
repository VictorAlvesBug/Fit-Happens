import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DiaryEntry } from "@fit-happens/shared";
import { addDays } from "./format";

/**
 * Cache local do Diário: guarda no aparelho os 15 dias em volta de hoje
 * (7 antes, hoje e 7 depois) para o Diário abrir na hora e mostrar o que já
 * foi visto mesmo sem conexão. Um arquivo por usuário.
 */

export const CACHE_DAYS_AROUND = 7;

export interface DiaryCacheData {
  entriesByDate: Record<string, DiaryEntry[]>;
  notesByDate: Record<string, string>;
}

const key = (userId: string) => `fh:diary:v1:${userId}`;

/** Os 15 dias do cache (do mais antigo ao mais novo), em volta de `today`. */
export function cacheWindow(today: string): string[] {
  const out: string[] = [];
  for (let i = -CACHE_DAYS_AROUND; i <= CACHE_DAYS_AROUND; i++) out.push(addDays(today, i));
  return out;
}

/** Só os dias da janela; o que sai dela some do cache. */
export function pruneToWindow(data: DiaryCacheData, today: string): DiaryCacheData {
  const days = new Set(cacheWindow(today));
  const entriesByDate: DiaryCacheData["entriesByDate"] = {};
  const notesByDate: DiaryCacheData["notesByDate"] = {};
  for (const date of days) {
    if (data.entriesByDate[date]) entriesByDate[date] = data.entriesByDate[date]!;
    if (data.notesByDate[date] != null) notesByDate[date] = data.notesByDate[date]!;
  }
  return { entriesByDate, notesByDate };
}

export async function readDiaryCache(userId: string, today: string): Promise<DiaryCacheData | null> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DiaryCacheData>;
    if (!parsed || typeof parsed.entriesByDate !== "object") return null;
    return pruneToWindow({ entriesByDate: parsed.entriesByDate ?? {}, notesByDate: parsed.notesByDate ?? {} }, today);
  } catch {
    return null; // cache ilegível: ignora, a API é a fonte
  }
}

export async function writeDiaryCache(userId: string, data: DiaryCacheData, today: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId), JSON.stringify(pruneToWindow(data, today)));
  } catch {
    // sem espaço ou sem permissão: o cache é só uma comodidade
  }
}

export async function clearDiaryCache(userId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key(userId));
  } catch {
    // nada a fazer
  }
}
