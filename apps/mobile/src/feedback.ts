import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import { Platform } from "react-native";
import { FEEDBACK_MAX_CHARS, FEEDBACK_MAX_PHOTOS, type FeedbackType } from "@fit-happens/shared";
import { ApiError } from "./api";
import { API_URL } from "./config";

export { FEEDBACK_MAX_CHARS, FEEDBACK_MAX_PHOTOS };

export interface FeedbackDraft {
  type: FeedbackType;
  text: string;
  /** Fotos (arquivos locais já reduzidos). */
  photos: string[];
}

/** Envia a mensagem com as fotos numa única requisição (multipart). */
export async function sendFeedback(draft: FeedbackDraft, token: string | null): Promise<void> {
  const form = new FormData();
  form.append("type", draft.type);
  form.append("text", draft.text);
  form.append("appVersion", Constants.expoConfig?.version ?? "");
  form.append("device", `${Platform.OS} ${String(Platform.Version)}`);
  for (const uri of draft.photos) {
    // React Native aceita { uri, name, type } como arquivo no FormData.
    form.append("photo", { uri, name: "foto.jpg", type: "image/jpeg" } as unknown as Blob);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/feedback`, {
      method: "POST",
      headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: form,
    });
  } catch {
    throw new ApiError(0, "Você está sem internet. Ligue o Wi-Fi ou os dados e tente de novo.");
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(res.status, data?.error ?? `Erro ${res.status} no servidor`);
  }
}

// ---------- Mensagem guardada no aparelho (sem internet) ----------

const outboxKey = (userId: string) => `fh:fb:${userId}`;

export async function readOutbox(userId: string): Promise<FeedbackDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(outboxKey(userId));
    return raw ? (JSON.parse(raw) as FeedbackDraft) : null;
  } catch {
    return null;
  }
}

export async function saveOutbox(userId: string, draft: FeedbackDraft): Promise<void> {
  await AsyncStorage.setItem(outboxKey(userId), JSON.stringify(draft));
}

export async function clearOutbox(userId: string): Promise<void> {
  await AsyncStorage.removeItem(outboxKey(userId));
}

/** Tenta enviar a mensagem guardada. Sem internet, mantém guardada; recusada pela API, descarta (não adianta repetir). */
export async function flushOutbox(userId: string, token: string | null): Promise<boolean> {
  const draft = await readOutbox(userId);
  if (!draft) return false;
  try {
    await sendFeedback(draft, token);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) return false;
    if (e instanceof ApiError && e.status === 401) return false;
  }
  await clearOutbox(userId);
  return true;
}
