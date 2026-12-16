import { useCallback } from "react";
import type { User, UserSettings } from "@fit-happens/shared";
import { useAuth } from "@/auth";
import { todayISO } from "@/format";

/**
 * Altera configurações do usuário. Aplica na hora (a tela já reflete a mudança)
 * e confirma na API; se a API recusar, volta ao valor anterior e repassa o erro.
 */
export function useUpdateSettings() {
  const { user, setUser, call } = useAuth();
  return useCallback(
    async (patch: Partial<UserSettings>) => {
      if (!user) return;
      const before = user;
      setUser({ ...user, settings: { ...user.settings, ...patch } });
      try {
        const res = await call<{ user: User }>("/api/me/settings", {
          method: "PATCH",
          // Meta nova vale a partir de hoje; a anterior fica guardada com o período em que valeu.
          body: patch.goals || patch.mealSlots ? { ...patch, goalsFrom: todayISO() } : patch,
        });
        setUser(res.user);
      } catch (e) {
        setUser(before);
        throw e;
      }
    },
    [user, setUser, call],
  );
}
