import { Platform, useWindowDimensions } from "react-native";

/** Largura da coluna do app em telas médias na web (a mesma de public/index.html). */
export const WEB_MAX_WIDTH = 600;
/** A partir daqui (web) o app usa o layout largo: menu lateral e telas em colunas (public/index.html repete o valor). */
export const WIDE_MIN = 900;
/** Largura do menu lateral no layout largo. */
export const SIDEBAR_WIDTH = 210;

/** true na web com janela larga (>= WIDE_MIN px): menu à esquerda no lugar do menu inferior. */
export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return Platform.OS === "web" && width >= WIDE_MIN;
}

/** Largura disponível para o app: a da janela; em telas médias na web, a da coluna central; no layout largo, a janela menos o menu lateral. */
export function useAppWidth(): number {
  const { width } = useWindowDimensions();
  if (Platform.OS !== "web") return width;
  if (width >= WIDE_MIN) return width - SIDEBAR_WIDTH;
  return width >= 640 ? WEB_MAX_WIDTH : width;
}
