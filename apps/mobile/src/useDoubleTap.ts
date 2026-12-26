import { useRef } from "react";
import type { GestureResponderEvent } from "react-native";

/**
 * Duplo toque em qualquer ponto da tela (inclusive sobre campos desabilitados).
 * Devolve props para um ScrollView/View; arrastos (rolagem) não contam como toque.
 */
export function useDoubleTap(onDouble: () => void, enabled = true) {
  const down = useRef<{ x: number; y: number } | null>(null);
  const last = useRef(0);
  return {
    onTouchStart: (e: GestureResponderEvent) => {
      down.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
    },
    onTouchEnd: (e: GestureResponderEvent) => {
      const d = down.current;
      down.current = null;
      if (!enabled || !d) return;
      if (Math.abs(e.nativeEvent.pageX - d.x) > 12 || Math.abs(e.nativeEvent.pageY - d.y) > 12) return;
      const now = Date.now();
      if (now - last.current < 350) {
        last.current = 0;
        onDouble();
      } else {
        last.current = now;
      }
    },
  };
}
