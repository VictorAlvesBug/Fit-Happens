import { useEffect, useState } from "react";
import { Keyboard } from "react-native";

/** Altura do teclado na tela (0 com o teclado fechado). Na web Keyboard.metrics não existe: fica 0. */
export function useKeyboardHeight(): number {
  const [h, setH] = useState(() => Keyboard.metrics?.()?.height ?? 0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setH(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setH(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return h;
}
