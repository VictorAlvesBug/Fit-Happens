import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import type { BodyLog, BodyPose } from "@fit-happens/shared";

/**
 * Câmera do app com foto de referência (a primeira foto da mesma pose fica transparente por cima, para a pessoa
 * se encaixar no mesmo lugar). Aqui ficam as preferências (guardadas no aparelho) e a entrega da foto à tela que a pediu.
 */

const REF_ON_KEY = "fh:cam:refOn";
const refPickKey = (pose: BodyPose) => `fh:cam:refPick:${pose}`;

/** Mostrar a referência na câmera? Padrão: sim. A escolha feita na câmera (botão no topo) é lembrada; Ajustes também muda. */
export async function getRefOn(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(REF_ON_KEY)) !== "0";
  } catch {
    return true;
  }
}
export const setRefOn = (on: boolean) => AsyncStorage.setItem(REF_ON_KEY, on ? "1" : "0").catch(() => {});

/** Foto escolhida como referência "sempre" para a pose (id da foto), ou null = a primeira. */
export async function getRefPick(pose: BodyPose): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(refPickKey(pose));
  } catch {
    return null;
  }
}
export const setRefPick = (pose: BodyPose, id: string | null) =>
  (id ? AsyncStorage.setItem(refPickKey(pose), id) : AsyncStorage.removeItem(refPickKey(pose))).catch(() => {});

export interface RefPhoto {
  id: string;
  /** Data do registro (AAAA-MM-DD). */
  date: string;
}

/** Fotos da pose em todos os registros, da mais antiga à mais nova; a primeira é a referência padrão. */
export function refPhotosFor(logs: BodyLog[] | null, pose: BodyPose): RefPhoto[] {
  return (logs ?? [])
    .flatMap((l) => (l.photos ?? []).filter((p) => p.pose === pose).map((p) => ({ id: p.id, date: l.date })))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---------- entrega da foto ----------

export interface CapturedPhoto {
  uri: string;
  width: number;
  height: number;
}

let resolver: ((photo: CapturedPhoto | null) => void) | null = null;

/** Abre a câmera do app e devolve a foto tirada (arquivo e tamanho, sem reduzir), ou null se a pessoa fechou. */
export function takePhotoInApp(pose: BodyPose): Promise<CapturedPhoto | null> {
  return new Promise((resolve) => {
    resolver?.(null);
    resolver = resolve;
    router.push({ pathname: "/camera", params: { pose } });
  });
}

export function finishCamera(photo: CapturedPhoto | null): void {
  const r = resolver;
  resolver = null;
  r?.(photo);
}
