import { createContext, useContext, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import type { ThemePreference } from "@fit-happens/shared";

/**
 * Paletas do app, seguindo os wireframes: cinzas neutros, azul só nas ações
 * principais, verde/amarelo/vermelho suaves para "na meta / abaixo / acima".
 */
const light = {
  background: "#F4F4F5",
  surface: "#FFFFFF",
  /** Fundo de chips, etiquetas e campos dentro de cards. */
  surfaceAlt: "#F4F4F5",
  border: "#E4E4E7",
  borderStrong: "#A1A1AA",
  text: "#18181B",
  textMuted: "#52525B",
  textSubtle: "#71717A",
  primary: "#1D4ED8",
  primarySoft: "#DBEAFE",
  onPrimary: "#FFFFFF",
  positive: "#166534",
  positiveSoft: "#E7F5EC",
  negative: "#B91C1C",
  negativeSoft: "#FDECEA",
  warning: "#7A5A12",
  warningSoft: "#FBF4E1",
  overlay: "rgba(24, 24, 27, 0.55)",
  toast: "#18181B",
  onToast: "#FFFFFF",
  toastAction: "#93C5FD",
  chartOk: "#7CC49A",
  chartUnder: "#E9C46A",
  chartOver: "#E8907F",
  /** Cores de macro (neutras por enquanto; os wireframes usam só as letras C, G e P). */
  carbs: "#18181B",
  fat: "#18181B",
  protein: "#18181B",
};

export type Palette = typeof light;

const dark: Palette = {
  background: "#09090B",
  surface: "#18181B",
  surfaceAlt: "#27272A",
  border: "#27272A",
  borderStrong: "#52525B",
  text: "#FAFAFA",
  textMuted: "#A1A1AA",
  textSubtle: "#71717A",
  primary: "#3B82F6",
  primarySoft: "#1E3A8A",
  onPrimary: "#FFFFFF",
  positive: "#4ADE80",
  positiveSoft: "#052E16",
  negative: "#F87171",
  negativeSoft: "#450A0A",
  warning: "#FACC15",
  warningSoft: "#422006",
  overlay: "rgba(0, 0, 0, 0.6)",
  toast: "#FAFAFA",
  onToast: "#18181B",
  toastAction: "#1D4ED8",
  chartOk: "#5FAF82",
  chartUnder: "#D4AF4F",
  chartOver: "#D9796A",
  carbs: "#FAFAFA",
  fat: "#FAFAFA",
  protein: "#FAFAFA",
};

const ThemePreferenceContext = createContext<ThemePreference>("system");

/** Define a preferência de tema (Automático, Claro ou Escuro) para as telas abaixo. */
export function ThemePreferenceProvider({ value, children }: { value: ThemePreference; children: ReactNode }) {
  return <ThemePreferenceContext.Provider value={value}>{children}</ThemePreferenceContext.Provider>;
}

/** true quando o tema efetivo é o escuro. */
export function useIsDark(): boolean {
  const pref = useContext(ThemePreferenceContext);
  const system = useColorScheme();
  return pref === "dark" || (pref === "system" && system === "dark");
}

export function usePalette(): Palette {
  return useIsDark() ? dark : light;
}
