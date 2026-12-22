import { createContext, useContext, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, View } from "react-native";
import { usePalette } from "@/theme";

/** Verdadeiro quando o usuário puxou o painel para cima: telas podem mostrar mais detalhes. */
export const ExpandedContext = createContext(false);
export const usePanelExpanded = () => useContext(ExpandedContext);

/**
 * Gestos da alça dos painéis: arrastar para baixo fecha; arrastar para cima expande (e
 * arrastar para baixo de novo recolhe antes de fechar).
 */
export function usePanelGesture(onClose: () => void) {
  const translateY = useRef(new Animated.Value(0)).current;
  const [expanded, setExpanded] = useState(false);
  const live = useRef({ onClose, expanded });
  live.current = { onClose, expanded };
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
        onPanResponderMove: (_, g) => translateY.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          const down = g.dy > 70 || g.vy > 0.9;
          const up = g.dy < -40 || g.vy < -0.9;
          if (up && !live.current.expanded) setExpanded(true);
          else if (down && live.current.expanded) setExpanded(false);
          else if (down) {
            live.current.onClose();
            return;
          }
          Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
        },
        onPanResponderTerminate: () => Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start(),
      }),
    [translateY],
  );
  return { translateY, expanded, handleProps: responder.panHandlers };
}

/** Alça (barra cinza) com área de toque maior que o desenho. */
export function PanelHandle({ handleProps }: { handleProps: object }) {
  const c = usePalette();
  return (
    <View {...handleProps} accessibilityLabel="Arraste para baixo para fechar ou para cima para ampliar" style={{ alignSelf: "stretch", alignItems: "center", paddingTop: 16, paddingBottom: 22, marginTop: -14 }}>
      <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.border }} />
    </View>
  );
}

