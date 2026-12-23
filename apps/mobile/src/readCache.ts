import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Cópia local das leituras da API (GET), para o app abrir e mostrar o que já viu quando está sem conexão.
 * Cada resposta é guardada por usuário e caminho; sem rede, a última cópia é devolvida no lugar do erro.
 * É só leitura: alterações sem conexão ficam para a fila de envio (entrega 10b).
 */

const PREFIX = "fh:rc:";
const INDEX = (userId: string) => `${PREFIX}${userId}:index`;
/** Respostas maiores que isso não são guardadas (o Android limita o tamanho de cada valor do AsyncStorage). */
const MAX_BYTES = 1_500_000;
/** Quantas respostas guardar por usuário (as menos recentes saem primeiro). */
const MAX_ENTRIES = 80;

/** Caminhos que valem guardar. O Diário tem a própria cópia (diaryCache). */
const CACHEABLE: RegExp[] = [
  /^\/api\/me(\?|$)/,
  /^\/api\/foods(\?|$)/, // meus alimentos
  /^\/api\/foods\/[^/?]+(\?|$)/, // detalhe de um alimento
  /^\/api\/foods\/search\?/, // buscas já feitas (recentes, meus, tudo)
  /^\/api\/recipes(\?|$)/,
  /^\/api\/recipes\/[^/?]+(\?|$)/,
  /^\/api\/body(\?|$)/,
  /^\/api\/progress/,
];
/** Nunca guardar: cada uma dessas depende do momento ou da internet. */
const NEVER: RegExp[] = [/^\/api\/foods\/(barcode|label|draft)/, /^\/api\/recipes\/draft/];

export const isCacheable = (path: string) => CACHEABLE.some((r) => r.test(path)) && !NEVER.some((r) => r.test(path));

const keyOf = (userId: string, path: string) => `${PREFIX}${userId}:${path}`;

async function readIndex(userId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(INDEX(userId));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export async function writeRead(userId: string, path: string, data: unknown): Promise<void> {
  try {
    const raw = JSON.stringify({ at: Date.now(), data });
    if (raw.length > MAX_BYTES) return;
    await AsyncStorage.setItem(keyOf(userId, path), raw);
    const index = [path, ...(await readIndex(userId)).filter((p) => p !== path)];
    const drop = index.splice(MAX_ENTRIES);
    await AsyncStorage.setItem(INDEX(userId), JSON.stringify(index));
    if (drop.length) await AsyncStorage.multiRemove(drop.map((p) => keyOf(userId, p)));
  } catch {
    // sem espaço ou sem permissão: o cache é só uma comodidade
  }
}

export async function readRead<T>(userId: string, path: string): Promise<{ data: T; at: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(keyOf(userId, path));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { at?: number; data?: T };
    return parsed && "data" in parsed ? { data: parsed.data as T, at: parsed.at ?? 0 } : null;
  } catch {
    return null;
  }
}

/** Apaga as cópias do usuário (ao sair da conta). */
export async function clearReads(userId: string): Promise<void> {
  try {
    const index = await readIndex(userId);
    await AsyncStorage.multiRemove([...index.map((p) => keyOf(userId, p)), INDEX(userId)]);
  } catch {
    // nada a fazer
  }
}
