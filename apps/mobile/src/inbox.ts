import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { InboxSummary } from "@fit-happens/shared";
import { useAuth } from "./auth";

/**
 * Quantos avisos e respostas a pessoa ainda não viu (ponto vermelho dos Ajustes e número de cada aba).
 * Recarrega toda vez que a tela volta ao foco; sem internet, só some o aviso (não é erro para mostrar).
 */
export function useInboxSummary(): InboxSummary {
  const { call } = useAuth();
  const [summary, setSummary] = useState<InboxSummary>({ notices: 0, replies: 0 });
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      call<InboxSummary>("/api/inbox")
        .then((s) => alive && setSummary(s))
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [call]),
  );
  return summary;
}

/** "27/12 02:55" no horário do aparelho. */
export function shortDateTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
