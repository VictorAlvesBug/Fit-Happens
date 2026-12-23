import { useEffect, useRef } from "react";
import { AppState } from "react-native";

/** Chama `callback` quando o app vai para segundo plano (a pessoa abriu outro app). Usa sempre a versão mais recente. */
export function useOnBackground(callback: () => void, enabled = true) {
  const latest = useRef(callback);
  latest.current = callback;
  useEffect(() => {
    if (!enabled) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") latest.current();
    });
    return () => sub.remove();
  }, [enabled]);
}
