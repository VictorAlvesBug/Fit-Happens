import AsyncStorage from "@react-native-async-storage/async-storage";
import { EMPTY_QUEUE, sane, type QueueState } from "./writeQueueLogic";

export * from "./writeQueueLogic";

/** Guarda a fila no aparelho, por usuário. */
const key = (userId: string) => `fh:wq:${userId}`;

export async function readQueue(userId: string): Promise<QueueState> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    return raw ? sane(JSON.parse(raw)) : EMPTY_QUEUE;
  } catch {
    return EMPTY_QUEUE;
  }
}

export async function saveQueue(userId: string, state: QueueState): Promise<void> {
  try {
    if (!state.pending.length && !state.refused.length) await AsyncStorage.removeItem(key(userId));
    else await AsyncStorage.setItem(key(userId), JSON.stringify(state));
  } catch {
    // sem espaço: a fila continua em memória até o app fechar
  }
}

