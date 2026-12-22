import { useCallback, useMemo } from "react";
import { useAuth } from "@/auth";
import { useUpdateSettings } from "@/settings";

/** Favoritos (estrelinha) de alimentos e receitas: ids guardados nas configurações. */
export function useFavorites() {
  const { user } = useAuth();
  const update = useUpdateSettings();
  const list = user?.settings.favorites;
  const ids = useMemo(() => new Set(list ?? []), [list]);
  const toggle = useCallback(
    (id: string) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      return update({ favorites: [...next] });
    },
    [ids, update],
  );
  return { ids, isFavorite: (id: string) => ids.has(id), toggle };
}
