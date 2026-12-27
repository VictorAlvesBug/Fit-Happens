import { useCallback, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { BodyLog } from "@fit-happens/shared";
import { ApiError } from "./api";
import { useAuth } from "./auth";
import { API_URL } from "./config";

/**
 * Registros corporais: lista compartilhada entre a aba Corpo e as telas de
 * registro (um store simples, sem provider), envio de fotos e formatação.
 */

interface BodyState {
  /** Dono da lista carregada (a lista de outro usuário é ignorada). */
  ownerId: string | null;
  logs: BodyLog[] | null;
  error: string | null;
  loading: boolean;
}

let state: BodyState = { ownerId: null, logs: null, error: null, loading: false };
const listeners = new Set<() => void>();
const setState = (patch: Partial<BodyState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

const byDateDesc = (a: BodyLog, b: BodyLog) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0);

export function useBodyLogs() {
  const { call, user } = useAuth();
  const snap = useSyncExternalStore(subscribe, () => state);
  const userId = user?._id ?? null;
  const mine = snap.ownerId === userId;

  const reload = useCallback(async () => {
    setState({ loading: true, ...(state.ownerId !== userId ? { ownerId: userId, logs: null } : {}) });
    try {
      const r = await call<{ logs: BodyLog[] }>("/api/body");
      setState({ ownerId: userId, logs: r.logs, error: null });
    } catch (e) {
      setState({ error: e instanceof Error ? e.message : "Não foi possível carregar os registros." });
    } finally {
      setState({ loading: false });
    }
  }, [call, userId]);

  /** Coloca (ou troca) um registro na lista. */
  const upsert = useCallback((log: BodyLog) => {
    const others = (state.logs ?? []).filter((l) => l._id !== log._id);
    setState({ logs: [...others, log].sort(byDateDesc) });
  }, []);

  const remove = useCallback((id: string) => {
    setState({ logs: (state.logs ?? []).filter((l) => l._id !== id) });
  }, []);

  return {
    logs: mine ? snap.logs : null,
    error: mine ? snap.error : null,
    loading: snap.loading,
    reload,
    upsert,
    remove,
  };
}

/** Endereço da foto na API (a imagem só sai com o token do dono). */
export const photoUrl = (id: string) => `${API_URL}/api/body/photos/${id}`;

/** Lado maior da foto enviada, em px. */
const PHOTO_MAX_SIDE = 1600;

/**
 * Abre a câmera ou a galeria e devolve a foto já reduzida (JPEG, lado maior
 * de até 1600 px), ou null se o usuário cancelou.
 */
export async function pickPhoto(source: "camera" | "library"): Promise<string | null> {
  if (source === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("Permita o uso da câmera para tirar a foto.");
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1, exif: false };
  const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return shrinkPhoto(asset.uri, asset.width, asset.height);
}

/** Reduz a foto (JPEG, lado maior de até 1600 px). Usada pela galeria, pela câmera do sistema e pela câmera do app. */
export async function shrinkPhoto(uri: string, width: number, height: number): Promise<string> {
  const ctx = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > PHOTO_MAX_SIDE) {
    ctx.resize(width >= height ? { width: PHOTO_MAX_SIDE } : { height: PHOTO_MAX_SIDE });
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}

/** Envia a foto (arquivo local) e devolve o id dela na API. */
export async function uploadPhoto(uri: string, token: string | null): Promise<string> {
  const form = new FormData();
  if (Platform.OS === "web") {
    // Na web o FormData só aceita Blob: lê a foto (blob: ou data:) do endereço local.
    form.append("file", await (await fetch(uri)).blob(), "foto.jpg");
  } else {
    // React Native aceita { uri, name, type } como arquivo no FormData.
    form.append("file", { uri, name: "foto.jpg", type: "image/jpeg" } as unknown as Blob);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/body/photos`, {
      method: "POST",
      headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: form,
    });
  } catch {
    throw new ApiError(0, "Você está sem internet. Ligue o Wi-Fi ou os dados e tente de novo.");
  }
  const data = (await res.json().catch(() => null)) as { error?: string; photo?: { _id: string } } | null;
  if (!res.ok || !data?.photo) throw new ApiError(res.status, data?.error ?? `Erro ${res.status} ao enviar a foto`);
  return data.photo._id;
}

// ---------- Formatação ----------

const fixed = (n: number, decimals: number) => n.toFixed(decimals).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/** "82,4" (peso sempre com uma casa). */
export const kg = (n: number) => fixed(n, 1);

/** Valor com o número de casas pedido, sem separador de milhar no decimal. */
export function num(n: number, decimals: number): string {
  if (decimals === 0) return Math.round(n).toLocaleString("pt-BR");
  return fixed(n, decimals);
}

/** "−0,8" / "+0,3" (sinal de menos de verdade). */
export function signed(n: number, decimals = 1): string {
  const r = Number(n.toFixed(decimals));
  if (r === 0) return num(0, decimals);
  return `${r < 0 ? "−" : "+"}${num(Math.abs(r), decimals)}`;
}

/** Número digitado ("82,4" ou "82.4"), ou null. */
export function parseNumber(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Texto principal de um registro: "82,4 kg · BF 18,2%". */
export const logTitle = (l: BodyLog) => `${kg(l.weightKg)} kg${l.bodyFatPct != null ? ` · BF ${num(l.bodyFatPct, 1)}%` : ""}`;
