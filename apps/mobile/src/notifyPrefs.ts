import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_WEIGH_REMINDER, type WeighReminder } from "@fit-happens/shared";

/**
 * Preferências de notificação, guardadas no aparelho por enquanto. O envio pelo servidor ainda não existe:
 * quando existir, estas escolhas passam a valer (e a ir para a conta).
 */
export const NOTIFY_KEYS = {
  notices: "fh:notify:notices",
  replies: "fh:notify:replies",
  reminders: "fh:notify:reminders",
  weekdaysOnly: "fh:notify:weekdaysOnly",
  useGoals: "fh:notify:useGoals",
  lead: "fh:notify:lead",
  meal: (id: string) => `fh:notify:meal:${id}`,
  /** "auto" ou "HH:MM" definido pela pessoa. */
  mealTime: (id: string) => `fh:notify:mealTime:${id}`,
  /** JSON de `WeighReminder`. */
  weigh: "fh:notify:weigh",
  weekly: "fh:notify:weekly",
  weeklyDay: "fh:notify:weeklyDay",
  weeklyTime: "fh:notify:weeklyTime",
} as const;

export type LeadMinutes = 15 | 30 | 60;

/** Lê e grava uma preferência booleana (ou de texto) do aparelho. O valor muda na hora; a gravação falha em silêncio. */
type Widen<T> = T extends boolean ? boolean : string;

export function useStoredPref<T extends string | boolean>(key: string, fallback: T): [Widen<T>, (v: Widen<T>) => void] {
  const [value, setValue] = useState<Widen<T>>(fallback as Widen<T>);
  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(key)
      .then((raw) => {
        if (!alive || raw == null) return;
        setValue((typeof fallback === "boolean" ? raw === "1" : raw) as Widen<T>);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = useCallback(
    (v: Widen<T>) => {
      setValue(v);
      AsyncStorage.setItem(key, typeof v === "boolean" ? (v ? "1" : "0") : v).catch(() => {});
    },
    [key],
  );
  return [value, set];
}

/** Lembrete de pesagem (frequência e horário), guardado como um só valor. */
export function useWeighReminder(): [WeighReminder, (patch: Partial<WeighReminder>) => void] {
  const [raw, setRaw] = useStoredPref(NOTIFY_KEYS.weigh, "");
  let cfg = DEFAULT_WEIGH_REMINDER;
  try {
    if (raw) cfg = { ...DEFAULT_WEIGH_REMINDER, ...(JSON.parse(raw) as Partial<WeighReminder>) };
  } catch {
    /* valor ilegível: volta ao padrão */
  }
  return [cfg, (patch) => setRaw(JSON.stringify({ ...cfg, ...patch }))];
}

/** "7:5" e "07:05" viram "07:05"; texto que não é horário volta `null`. */
export function parseTime(text: string): string | null {
  const m = /^\s*(\d{1,2})\s*[:h.]\s*(\d{1,2})\s*$/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}
