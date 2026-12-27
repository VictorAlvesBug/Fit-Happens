import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import type { AdminSummary } from "@fit-happens/shared";
import { useAuth } from "./auth";

/**
 * Totais do menu da administração, ou null para quem não é administrador. Quem decide é o servidor
 * (e-mail em ADMIN_EMAILS): contas comuns recebem 403 e o app não mostra a linha "Administração".
 */
export function useAdminSummary(): AdminSummary | null {
  const { call } = useAuth();
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      call<AdminSummary>("/api/admin")
        .then((s) => alive && setSummary(s))
        .catch(() => alive && setSummary(null));
      return () => {
        alive = false;
      };
    }, [call]),
  );
  return summary;
}
