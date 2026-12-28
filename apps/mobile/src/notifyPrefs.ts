import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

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
