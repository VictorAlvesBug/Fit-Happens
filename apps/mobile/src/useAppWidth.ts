import { Platform, useWindowDimensions } from "react-native";

/** Largura da coluna do app em telas largas na web (a mesma de public/index.html). */
export const WEB_MAX_WIDTH = 600;

/** Largura disponível para o app: a da janela ou, na web em tela larga, a da coluna central. */
export function useAppWidth(): number {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= 640 ? WEB_MAX_WIDTH : width;
}
