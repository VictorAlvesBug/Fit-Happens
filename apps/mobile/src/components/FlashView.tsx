import { useEffect, useRef, type ReactNode } from "react";
import { Animated } from "react-native";
import { usePalette } from "@/theme";

/** Faz o conteúdo piscar com um fundo suave (4 vezes) para o usuário achar o item. */
export function FlashView({ active, children }: { active: boolean; children: ReactNode }) {
  const c = usePalette();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!active) {
      v.setValue(0);
      return;
    }
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 350, useNativeDriver: false }),
        Animated.timing(v, { toValue: 0, duration: 350, useNativeDriver: false }),
      ]),
      { iterations: 4 },
    );
    anim.start();
    return () => anim.stop();
  }, [active, v]);
  const backgroundColor = v.interpolate({ inputRange: [0, 1], outputRange: [`${c.primarySoft}00`, c.primarySoft] });
  return <Animated.View style={{ backgroundColor, borderRadius: 8 }}>{children}</Animated.View>;
}
